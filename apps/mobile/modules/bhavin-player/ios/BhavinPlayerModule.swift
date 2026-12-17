import AVFoundation
import AVKit
import ExpoModulesCore
import UIKit

final class BhavinIosMediaPlayerView: ExpoView {
  let onPlayerEvent = EventDispatcher()

  private var player: AVPlayer?
  private var audioPlayer: AVPlayer?
  private let playerLayer = AVPlayerLayer()
  private var pipController: AVPictureInPictureController?
  private var timeObserver: Any?
  private var statusObservation: NSKeyValueObservation?
  private var currentUrl: String?
  private var currentAudioTrackUrl: String?
  private var currentHeadersJson: String = "{}"
  private var isLiveMode: Bool = false
  private var isLiteMode: Bool = false
  private var isMuted: Bool = false
  private var startPositionMs: Double = 0
  private var lastCommand: String?
  private var aspectMode: String = "stretch"
  private var pinchZoomEnabled: Bool = true
  private var zoomScale: CGFloat = 1.0
  private var lastSyncHardSeekAt: TimeInterval = 0
  private var lastSyncDriftMs: Int = 0
  private var pendingLoadWork: DispatchWorkItem?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    clipsToBounds = true
    playerLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(playerLayer)

    let pinch = UIPinchGestureRecognizer(target: self, action: #selector(handlePinch(_:)))
    addGestureRecognizer(pinch)

    let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
    doubleTap.numberOfTapsRequired = 2
    addGestureRecognizer(doubleTap)
  }

  @objc private func handlePinch(_ gr: UIPinchGestureRecognizer) {
    guard pinchZoomEnabled else { return }
    if gr.state == .changed {
      zoomScale = min(max(zoomScale * gr.scale, 1.0), 3.0)
      gr.scale = 1.0
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      playerLayer.setAffineTransform(CGAffineTransform(scaleX: zoomScale, y: zoomScale))
      CATransaction.commit()
    }
  }

  @objc private func handleDoubleTap(_ gr: UITapGestureRecognizer) {
    guard pinchZoomEnabled else { return }
    if zoomScale > 1.06 {
      zoomScale = 1.0
      playerLayer.setAffineTransform(.identity)
    } else {
      let nextMode = aspectMode == "fit" ? "stretch" : "fit"
      setAspectMode(nextMode)
      emitJson(["type": "aspectChanged", "mode": nextMode])
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    playerLayer.setAffineTransform(.identity)
    playerLayer.frame = bounds
    if zoomScale > 1.01 {
      playerLayer.setAffineTransform(CGAffineTransform(scaleX: zoomScale, y: zoomScale))
    }
    CATransaction.commit()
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

  private func configureAudioSession() {
    let session = AVAudioSession.sharedInstance()
    do {
      if isMuted || isLiteMode {
        try session.setCategory(.playback, mode: .moviePlayback, options: [.mixWithOthers])
      } else {
        try session.setCategory(.playback, mode: .moviePlayback, options: [])
      }
      try session.setActive(true)
    } catch {
      // ignore session contention errors
    }
  }

  private func scheduleLoad() {
    pendingLoadWork?.cancel()
    let work = DispatchWorkItem { [weak self] in
      self?.loadCurrent()
    }
    pendingLoadWork = work
    DispatchQueue.main.async(execute: work)
  }

  private func tearDown() {
    pendingLoadWork?.cancel()
    pendingLoadWork = nil
    if let obs = timeObserver {
      player?.removeTimeObserver(obs)
      timeObserver = nil
    }
    statusObservation?.invalidate()
    statusObservation = nil
    pipController = nil
    audioPlayer?.pause()
    audioPlayer = nil
    player?.pause()
    playerLayer.player = nil
    player = nil
  }

  private func syncPairedAudio(force: Bool = false) {
    guard let av = player, let ap = audioPlayer else { return }
    let vSec = CMTimeGetSeconds(av.currentTime())
    let aSec = CMTimeGetSeconds(ap.currentTime())
    guard vSec.isFinite && vSec >= 0 else { return }
    if force || !aSec.isFinite || abs(aSec - vSec) > 0.14 {
      ap.seek(
        to: CMTime(seconds: vSec, preferredTimescale: 600),
        toleranceBefore: .zero,
        toleranceAfter: .zero
      )
    }
    if av.rate > 0 && ap.rate == 0 {
      ap.rate = av.rate
    } else if av.rate == 0 && ap.rate > 0 {
      ap.pause()
    }
  }

  private func loadCurrent() {
    guard let urlStr = currentUrl, !urlStr.isEmpty, let uri = URL(string: urlStr) else { return }
    tearDown()
    configureAudioSession()

    var headers = parseHeaders()
    if headers["User-Agent"] == nil {
      headers["User-Agent"] = isLiveMode
        ? "IPTVSmartersPro/3.1.5.1 (iOS) BhavinPlayer/6.2"
        : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) BhavinPlayer/6.2"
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
    av.isMuted = isMuted || (currentAudioTrackUrl != nil)
    av.allowsExternalPlayback = !isLiteMode // Native AirPlay support on iPhone/iPad
    av.automaticallyWaitsToMinimizeStalling = !isLiveMode
    player = av
    playerLayer.player = av

    if let audStr = currentAudioTrackUrl, !audStr.isEmpty, let audUri = URL(string: audStr) {
      let audAsset = AVURLAsset(url: audUri, options: ["AVURLAssetHTTPHeaderFieldsKey": headers])
      let audItem = AVPlayerItem(asset: audAsset)
      let ap = AVPlayer(playerItem: audItem)
      ap.isMuted = isMuted
      ap.automaticallyWaitsToMinimizeStalling = false
      audioPlayer = ap
    }

    if !isLiteMode, AVPictureInPictureController.isPictureInPictureSupported() {
      pipController = AVPictureInPictureController(playerLayer: playerLayer)
    }

    statusObservation = item.observe(\.status, options: [.new]) { [weak self] it, _ in
      guard let self = self else { return }
      DispatchQueue.main.async {
        switch it.status {
        case .readyToPlay:
          if !self.isLiveMode && self.startPositionMs > 0 {
            let t = CMTime(seconds: self.startPositionMs / 1000.0, preferredTimescale: 600)
            av.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
            self.audioPlayer?.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
          }
          self.syncPairedAudio(force: true)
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
    }

    let interval = CMTime(seconds: 0.35, preferredTimescale: 600)
    timeObserver = av.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
      guard let self = self, let curItem = av.currentItem else { return }
      self.syncPairedAudio(force: false)
      let posSec = CMTimeGetSeconds(time)
      let posMs = posSec.isFinite ? max(0, Int(posSec * 1000.0)) : 0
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
        "height": Int(natSize.height),
        "driftMs": self.lastSyncDriftMs
      ])
    }

    av.play()
    audioPlayer?.play()
  }

  func setSourceUrl(_ url: String?) {
    guard let u = url, !u.isEmpty, u != currentUrl else { return }
    currentUrl = u
    scheduleLoad()
  }

  func setAudioTrackUrl(_ url: String?) {
    let next = (url ?? "").isEmpty ? nil : url
    if next == currentAudioTrackUrl { return }
    currentAudioTrackUrl = next
    if currentUrl != nil { scheduleLoad() }
  }

  func setHeadersJson(_ json: String?) {
    let next = json ?? "{}"
    if next == currentHeadersJson { return }
    currentHeadersJson = next
    if currentUrl != nil { scheduleLoad() }
  }

  func setLive(_ live: Bool) {
    isLiveMode = live
  }

  func setLite(_ lite: Bool) {
    isLiteMode = lite
  }

  func setMuted(_ muted: Bool) {
    isMuted = muted
    configureAudioSession()
    if let ap = audioPlayer {
      player?.isMuted = true
      ap.isMuted = muted
    } else {
      player?.isMuted = muted
    }
  }

  func setStartPositionMs(_ ms: Double) {
    startPositionMs = max(0, ms)
  }

  func setPinchZoom(_ enabled: Bool) {
    pinchZoomEnabled = enabled
  }

  func setAspectMode(_ mode: String?) {
    aspectMode = mode ?? "stretch"
    zoomScale = 1.0
    playerLayer.setAffineTransform(.identity)
    switch aspectMode {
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
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      switch parts.first {
      case "play":
        av.play()
        self.audioPlayer?.play()
      case "pause":
        av.pause()
        self.audioPlayer?.pause()
      case "togglePlay":
        if av.rate > 0 {
          av.pause()
          self.audioPlayer?.pause()
        } else {
          av.play()
          self.audioPlayer?.play()
        }
      case "reload":
        self.loadCurrent()
      case "seek":
        if let ms = Double(parts.dropFirst().first ?? "") {
          let t = CMTime(seconds: max(0, ms / 1000.0), preferredTimescale: 600)
          av.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
          self.audioPlayer?.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
        }
      case "seekBy":
        if let deltaMs = Double(parts.dropFirst().first ?? "") {
          let cur = CMTimeGetSeconds(av.currentTime())
          let t = CMTime(seconds: max(0, cur + deltaMs / 1000.0), preferredTimescale: 600)
          av.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
          self.audioPlayer?.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
        }
      case "syncTo":
        // Native +/-20ms PLL sync to Hi-Res FLAC playback clock
        guard let targetMs = Double(parts.count > 1 ? parts[1] : "") else { return }
        let wantPlay = (parts.count > 2 ? parts[2] : "true") == "true"
        let force = (parts.count > 3 ? parts[3] : "") == "force"
        let curSec = CMTimeGetSeconds(av.currentTime())
        let curMs = curSec.isFinite ? curSec * 1000.0 : 0.0
        let drift = targetMs - curMs
        self.lastSyncDriftMs = Int(drift.rounded())

        if !wantPlay {
          if av.rate > 0 { av.pause() }
          self.audioPlayer?.pause()
          if force || abs(drift) > 150 {
            let t = CMTime(seconds: max(0, targetMs / 1000.0), preferredTimescale: 600)
            av.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
          }
          return
        }

        let now = Date().timeIntervalSince1970
        if force || (abs(drift) > 1500 && (now - self.lastSyncHardSeekAt) > 5.0) {
          self.lastSyncHardSeekAt = now
          let t = CMTime(seconds: max(0, targetMs / 1000.0), preferredTimescale: 600)
          av.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero)
          av.rate = 1.0
        } else if abs(drift) > 35 {
          let nudge = Float(max(-0.08, min(0.08, drift / 2200.0)))
          av.rate = 1.0 + nudge
        } else {
          av.rate = 1.0
        }
      case "liveEdge":
        if let range = av.currentItem?.seekableTimeRanges.last?.timeRangeValue {
          av.seek(to: CMTimeRangeGetEnd(range))
        }
      case "speed":
        if let spd = Float(parts.dropFirst().first ?? "") {
          let clamped = min(max(spd, 0.5), 2.5)
          av.rate = clamped
          self.audioPlayer?.rate = clamped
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

    AsyncFunction("startVoiceSearchAsync") { (_ prompt: String?) -> String in
      return ""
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

    Function("listRecordings") { () -> String in
      return "[]"
    }

    Function("deleteRecording") { (_ path: String) -> Bool in
      return false
    }

    View(BhavinIosMediaPlayerView.self) {
      Events("onPlayerEvent")

      Prop("url") { (view: BhavinIosMediaPlayerView, url: String?) in
        self.activeView = view
        view.setSourceUrl(url)
      }
      Prop("audioTrackUrl") { (view: BhavinIosMediaPlayerView, url: String?) in
        view.setAudioTrackUrl(url)
      }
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
      Prop("pinchZoomEnabled") { (view: BhavinIosMediaPlayerView, enabled: Bool) in
        view.setPinchZoom(enabled)
      }
      Prop("cutoutFullscreen") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("command") { (view: BhavinIosMediaPlayerView, cmd: String?) in
        view.runCommand(cmd)
      }
    }
  }
}
