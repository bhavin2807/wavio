import AVFoundation
import AVKit
import ExpoModulesCore
import UIKit

final class BhavinIosMediaPlayerView: ExpoView {
  let onPlayerEvent = EventDispatcher()

  private var player: AVPlayer?
  private let playerLayer = AVPlayerLayer()
  private var pipController: AVPictureInPictureController?
  private var timeObserver: Any?
  private var statusObservation: NSKeyValueObservation?
  private var currentUrl: String?
  private var currentHeadersJson: String = "{}"
  private var isLiveMode: Bool = false
  private var isLiteMode: Bool = false
  private var isMuted: Bool = false
  private var startPositionMs: Double = 0
  private var lastCommand: String?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    playerLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(playerLayer)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    playerLayer.frame = bounds
  }

  private func emitJson(_ dict: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: dict),
          let str = String(data: data, encoding: .utf8) else { return }
    onPlayerEvent(["data": str])
  }

  private func parseHeaders() -> [String: String] {
    guard let data = currentHeadersJson.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      return [:]
    }
    var out: [String: String] = [:]
    for (k, v) in obj {
      if let s = v as? String, !k.isEmpty, !s.isEmpty { out[k] = s }
    }
    return out
  }

  private func tearDown() {
    if let obs = timeObserver {
      player?.removeTimeObserver(obs)
      timeObserver = nil
    }
    statusObservation?.invalidate()
    statusObservation = nil
    pipController = nil
    player?.pause()
    playerLayer.player = nil
    player = nil
  }

  private func loadCurrent() {
    guard let urlStr = currentUrl, !urlStr.isEmpty, let uri = URL(string: urlStr) else { return }
    tearDown()

    var headers = parseHeaders()
    if headers["User-Agent"] == nil {
      headers["User-Agent"] = isLiveMode
        ? "IPTVSmartersPro/3.1.5.1 (iOS) BhavinPlayer/4.0"
        : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) BhavinPlayer/4.0"
    }

    let asset = AVURLAsset(url: uri, options: ["AVURLAssetHTTPHeaderFieldsKey": headers])
    let item = AVPlayerItem(asset: asset)
    if isLiteMode {
      item.preferredPeakBitRate = 1_400_000
      item.preferredForwardBufferDuration = 3.0
    } else if isLiveMode {
      item.preferredForwardBufferDuration = 2.0
    }

    let av = AVPlayer(playerItem: item)
    av.isMuted = isMuted
    av.allowsExternalPlayback = !isLiteMode // Native AirPlay support on iPhone/iPad!
    av.automaticallyWaitsToMinimizeStalling = !isLiveMode
    player = av
    playerLayer.player = av

    if !isLiteMode, AVPictureInPictureController.isPictureInPictureSupported() {
      pipController = AVPictureInPictureController(playerLayer: playerLayer)
    }

    statusObservation = item.observe(\.status, options: [.new]) { [weak self] it, _ in
      guard let self = self else { return }
      switch it.status {
      case .readyToPlay:
        if !self.isLiveMode && self.startPositionMs > 0 {
          av.seek(to: CMTime(seconds: self.startPositionMs / 1000.0, preferredTimescale: 600))
        }
        self.emitJson(["type": "state", "state": "ready"])
      case .failed:
        let nsErr = it.error as NSError?
        self.emitJson([
          "type": "error",
          "code": "AVPLAYER_ERR",
          "httpStatus": nsErr?.code ?? 0,
          "message": it.error?.localizedDescription ?? "Playback error"
        ])
      default:
        break
      }
    }

    let interval = CMTime(seconds: 0.75, preferredTimescale: 600)
    timeObserver = av.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
      guard let self = self, let curItem = av.currentItem else { return }
      let posMs = max(0, Int(CMTimeGetSeconds(time) * 1000.0))
      let durSec = CMTimeGetSeconds(curItem.duration)
      let durMs = durSec.isFinite && durSec > 0 ? Int(durSec * 1000.0) : 0
      let natSize = curItem.presentationSize
      self.emitJson([
        "type": "progress",
        "positionMs": posMs,
        "durationMs": durMs,
        "isPlaying": av.rate > 0,
        "isBuffering": av.timeControlStatus == .waitingToPlayAtSpecifiedRate,
        "width": Int(natSize.width),
        "height": Int(natSize.height)
      ])
    }

    av.play()
  }

  func setSourceUrl(_ url: String?) {
    guard let u = url, !u.isEmpty, u != currentUrl else { return }
    currentUrl = u
    loadCurrent()
  }

  func setHeadersJson(_ json: String?) {
    let next = json ?? "{}"
    if next == currentHeadersJson { return }
    currentHeadersJson = next
    if currentUrl != nil { loadCurrent() }
  }

  func setLive(_ live: Bool) {
    isLiveMode = live
  }

  func setLite(_ lite: Bool) {
    isLiteMode = lite
  }

  func setMuted(_ muted: Bool) {
    isMuted = muted
    player?.isMuted = muted
  }

  func setStartPositionMs(_ ms: Double) {
    startPositionMs = max(0, ms)
  }

  func setAspectMode(_ mode: String?) {
    switch mode {
    case "fit":
      playerLayer.videoGravity = .resizeAspect
    case "zoom":
      playerLayer.videoGravity = .resizeAspectFill
    default:
      playerLayer.videoGravity = .resize
    }
  }

  func enterPip() -> Bool {
    guard let pip = pipController else { return false }
    DispatchQueue.main.async {
      if pip.isPictureInPictureActive {
        pip.stopPictureInPicture()
      } else {
        pip.startPictureInPicture()
      }
    }
    return true
  }

  func runCommand(_ cmd: String?) {
    guard let raw = cmd, !raw.isEmpty, raw != lastCommand else { return }
    lastCommand = raw
    let body = raw.contains(":") ? String(raw.split(separator: ":", maxSplits: 1)[1]) : raw
    let parts = body.split(separator: ":").map(String.init)
    guard let av = player else { return }
    DispatchQueue.main.async {
      switch parts.first {
      case "play": av.play()
      case "pause": av.pause()
      case "togglePlay": av.rate > 0 ? av.pause() : av.play()
      case "reload": self.loadCurrent()
      case "seek":
        if let ms = Double(parts.dropFirst().first ?? "") {
          av.seek(to: CMTime(seconds: max(0, ms / 1000.0), preferredTimescale: 600))
        }
      case "seekBy":
        if let deltaMs = Double(parts.dropFirst().first ?? "") {
          let cur = CMTimeGetSeconds(av.currentTime())
          av.seek(to: CMTime(seconds: max(0, cur + deltaMs / 1000.0), preferredTimescale: 600))
        }
      case "liveEdge":
        if let range = av.currentItem?.seekableTimeRanges.last?.timeRangeValue {
          av.seek(to: CMTimeRangeGetEnd(range))
        }
      case "speed":
        if let spd = Float(parts.dropFirst().first ?? "") {
          av.rate = min(max(spd, 0.5), 2.5)
        }
      default:
        break
      }
    }
  }

  deinit {
    tearDown()
  }
}

public class BhavinPlayerModule: Module {
  private weak var activeView: BhavinIosMediaPlayerView?

  public func definition() -> ModuleDefinition {
    Name("BhavinPlayer")

    Function("enterPipMode") { (_ aspectW: Int, _ aspectH: Int) -> Bool in
      return self.activeView?.enterPip() ?? false
    }

    Function("startRecording") { (_ url: String, _ headersJson: String?, _ fileName: String) -> Bool in
      return false
    }

    Function("stopRecording") { () -> [String: Any] in
      return ["active": false, "bytes": 0.0, "durationSec": 0, "path": ""]
    }

    Function("getRecordingStatus") { () -> [String: Any] in
      return ["active": false, "bytes": 0.0, "durationSec": 0, "path": ""]
    }

    View(BhavinIosMediaPlayerView.self) {
      Events("onPlayerEvent")

      Prop("url") { (view: BhavinIosMediaPlayerView, url: String?) in
        self.activeView = view
        view.setSourceUrl(url)
      }
      Prop("audioTrackUrl") { (_ view: BhavinIosMediaPlayerView, _ url: String?) in }
      Prop("headersJson") { (view: BhavinIosMediaPlayerView, json: String?) in
        view.setHeadersJson(json)
      }
      Prop("isLive") { (view: BhavinIosMediaPlayerView, live: Bool) in
        view.setLive(live)
      }
      Prop("liteMode") { (view: BhavinIosMediaPlayerView, lite: Bool) in
        view.setLite(lite)
      }
      Prop("ultraLite") { (view: BhavinIosMediaPlayerView, ultra: Bool) in
        if ultra { view.setLite(true) }
      }
      Prop("afrEnabled") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("muted") { (view: BhavinIosMediaPlayerView, muted: Bool) in
        view.setMuted(muted)
      }
      Prop("startPositionMs") { (view: BhavinIosMediaPlayerView, ms: Double) in
        view.setStartPositionMs(ms)
      }
      Prop("subtitleUrl") { (_ view: BhavinIosMediaPlayerView, _ url: String?) in }
      Prop("subtitleSize") { (_ view: BhavinIosMediaPlayerView, _ size: String?) in }
      Prop("subtitleColor") { (_ view: BhavinIosMediaPlayerView, _ color: String?) in }
      Prop("subtitleBgOpacity") { (_ view: BhavinIosMediaPlayerView, _ opacity: Int) in }
      Prop("aspectMode") { (view: BhavinIosMediaPlayerView, mode: String?) in
        view.setAspectMode(mode)
      }
      Prop("preferHindiAudio") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("preferredAudioLangs") { (_ view: BhavinIosMediaPlayerView, _ langs: String?) in }
      Prop("pinchZoomEnabled") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("cutoutFullscreen") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("command") { (view: BhavinIosMediaPlayerView, cmd: String?) in
        view.runCommand(cmd)
      }
    }
  }
}
