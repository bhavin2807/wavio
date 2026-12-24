import AVFoundation
import AVKit
import ExpoModulesCore
import Speech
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
  private var preferredAudioLangs: [String] = []
  private var subtitleUrl: String?
  private var subtitleCues: [(start: Double, end: Double, text: String)] = []
  private let subtitleLabel = UILabel()
  private var subtitleSize = "medium"
  private var subtitleColor = "white"
  private var subtitleOpacity = 55

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    clipsToBounds = true
    playerLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(playerLayer)
    subtitleLabel.numberOfLines = 0
    subtitleLabel.textAlignment = .center
    subtitleLabel.textColor = .white
    subtitleLabel.font = .boldSystemFont(ofSize: 17)
    subtitleLabel.backgroundColor = UIColor.black.withAlphaComponent(0.55)
    subtitleLabel.layer.cornerRadius = 6
    subtitleLabel.clipsToBounds = true
    subtitleLabel.isHidden = true
    addSubview(subtitleLabel)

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
    subtitleLabel.frame = CGRect(x: 16, y: max(0, bounds.height - 92), width: max(0, bounds.width - 32), height: 64)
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

  /// Emit the real AVPlayer failure (domain/code + HTTP status/comment from
  /// the item error log) so JS can show/act on it instead of a bare code.
  private func emitPlayerError(item: AVPlayerItem?, error: Error?, code: String) {
    let nsErr = error as NSError?
    var httpStatus = 0
    var comment = ""
    if let event = item?.errorLog()?.events.last {
      if event.errorStatusCode > 0 { httpStatus = event.errorStatusCode }
      comment = event.errorComment ?? ""
    }
    var message = error?.localizedDescription ?? "Playback error"
    if let nsErr {
      message += " [\(nsErr.domain) \(nsErr.code)]"
    }
    if !comment.isEmpty && !message.contains(comment) {
      message += " \(comment)"
    }
    emitJson([
      "type": "error",
      "code": code,
      "httpStatus": httpStatus,
      "message": message,
    ])
  }

  private func loadCurrent() {
    guard let urlStr = currentUrl, !urlStr.isEmpty else { return }
    // Try the URL verbatim first: percent-encoding the whole string
    // double-encodes existing %XX escapes in signed panel URLs (% -> %25),
    // which makes every such channel fail. Only encode as a fallback for
    // URLs containing raw spaces/illegal characters, preserving %.
    let fallbackAllowed = CharacterSet.urlQueryAllowed.union(CharacterSet(charactersIn: "%#"))
    let encoded = urlStr.addingPercentEncoding(withAllowedCharacters: fallbackAllowed) ?? urlStr
    guard let uri = URL(string: urlStr) ?? URL(string: encoded) else {
      emitJson(["type": "error", "code": "BAD_URL", "message": "Invalid stream URL"])
      return
    }
    tearDown()
    configureAudioSession()

    var headers = parseHeaders()
    if headers["User-Agent"] == nil {
      // Identical to the Android player's live UA: panels whitelist that
      // exact string and reject AVPlayer's default / unknown UAs.
      headers["User-Agent"] = isLiveMode
        ? "IPTVSmartersPro/3.1.5.1 (Linux;Android 14) ExoPlayerLib/2.19.1"
        : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) BhavinPlayer/6.2"
    }

    let asset = AVURLAsset(url: uri, options: ["AVURLAssetHTTPHeaderFieldsKey": headers])
    let item = AVPlayerItem(asset: asset)
    if isLiteMode {
      item.preferredPeakBitRate = 1_400_000
      item.preferredForwardBufferDuration = 3.0
    } else if isLiveMode {
      item.preferredForwardBufferDuration = 4.0
      item.canUseNetworkResourcesForLiveStreamingWhilePaused = true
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
          self.applyPreferredAudio()
          self.emitTracks()
          self.emitJson(["type": "state", "state": "ready"])
        case .failed:
          self.emitPlayerError(item: it, error: it.error, code: "AVPLAYER_ERR")
        default:
          break
        }
      }
    }

    NotificationCenter.default.removeObserver(self, name: .AVPlayerItemDidPlayToEndTime, object: nil)
    NotificationCenter.default.removeObserver(self, name: .AVPlayerItemFailedToPlayToEndTime, object: nil)
    NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
      self?.emitJson(["type": "state", "state": "ended"])
    }
    NotificationCenter.default.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: item, queue: .main) { [weak self] note in
      let err = note.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error
      self?.emitPlayerError(item: item, error: err, code: "FAILED_TO_END")
    }
    NotificationCenter.default.removeObserver(self, name: .AVPlayerItemPlaybackStalled, object: nil)
    NotificationCenter.default.addObserver(forName: .AVPlayerItemPlaybackStalled, object: item, queue: .main) { [weak self] _ in
      self?.emitJson(["type": "state", "state": "stalled"])
    }

    let interval = CMTime(seconds: 0.35, preferredTimescale: 600)
    timeObserver = av.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
      guard let self = self, let curItem = av.currentItem else { return }
      self.syncPairedAudio(force: false)
      let posSec = CMTimeGetSeconds(time)
      let posMs = posSec.isFinite ? max(0, Int(posSec * 1000.0)) : 0
      let durSec = CMTimeGetSeconds(curItem.duration)
      let durMs = durSec.isFinite && durSec > 0 ? Int(durSec * 1000.0) : 0
      self.updateSubtitle(at: posSec)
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

  private func trackItems(_ characteristic: AVMediaCharacteristic, groupIndex: Int) -> [[String: Any]] {
    guard let item = player?.currentItem,
          let group = item.asset.mediaSelectionGroup(forMediaCharacteristic: characteristic) else { return [] }
    let selected = item.currentMediaSelection.selectedMediaOption(in: group)
    return group.options.enumerated().map { idx, opt in
      [
        "groupIndex": groupIndex,
        "trackIndex": idx,
        "language": opt.locale?.identifier ?? "",
        "label": opt.displayName,
        "selected": opt == selected,
      ]
    }
  }
  private func emitTracks() {
    emitJson([
      "type": "tracks",
      "audio": trackItems(.audible, groupIndex: 0),
      "video": [],
      "subtitles": trackItems(.legible, groupIndex: 1),
    ])
  }
  private func applyPreferredAudio() {
    guard !preferredAudioLangs.isEmpty, let item = player?.currentItem,
          let group = item.asset.mediaSelectionGroup(forMediaCharacteristic: .audible) else { return }
    for lang in preferredAudioLangs {
      if let opt = group.options.first(where: { ($0.locale?.identifier ?? "").lowercased().hasPrefix(lang.lowercased()) }) {
        item.select(opt, in: group)
        return
      }
    }
  }
  func setPreferredAudioLangs(_ langs: String?) {
    preferredAudioLangs = (langs ?? "").split(separator: ",").map { String($0).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    applyPreferredAudio()
  }
  func setSubtitleUrl(_ url: String?) {
    subtitleUrl = url
    subtitleCues = []
    subtitleLabel.isHidden = true
    guard let url, let uri = URL(string: url) else { return }
    URLSession.shared.dataTask(with: uri) { [weak self] data, _, _ in
      guard let self, let data, let text = String(data: data, encoding: .utf8) else { return }
      let cues = Self.parseSubtitles(text)
      DispatchQueue.main.async { if self.subtitleUrl == url { self.subtitleCues = cues } }
    }.resume()
  }
  private static func parseSubtitles(_ text: String) -> [(start: Double, end: Double, text: String)] {
    func secs(_ raw: String) -> Double {
      let parts = raw.replacingOccurrences(of: ",", with: ".").split(separator: ":").map { Double($0) ?? 0 }
      return parts.reversed().enumerated().reduce(0) { $0 + $1.element * pow(60, Double($1.offset)) }
    }
    var out: [(Double, Double, String)] = []
    for block in text.components(separatedBy: "\n\n") {
      let lines = block.split(separator: "\n").map(String.init)
      guard let timing = lines.first(where: { $0.contains("-->") }) else { continue }
      let sides = timing.components(separatedBy: "-->")
      guard sides.count == 2 else { continue }
      let start = secs(sides[0].trimmingCharacters(in: .whitespaces))
      let end = secs(String(sides[1].trimmingCharacters(in: .whitespaces).split(separator: " ").first ?? "0"))
      let body = lines.filter { !$0.contains("-->") && Int($0) == nil && $0 != "WEBVTT" }
        .joined(separator: "\n")
        .replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
      if !body.isEmpty { out.append((start, end, body)) }
    }
    return out
  }
  private func updateSubtitle(at sec: Double) {
    guard !subtitleCues.isEmpty else { subtitleLabel.isHidden = true; return }
    let cue = subtitleCues.first { sec >= $0.start && sec <= $0.end }
    subtitleLabel.text = cue?.text
    subtitleLabel.isHidden = cue == nil
  }
  func setSubtitleStyle(size: String?, color: String?, opacity: Int?) {
    if let size { subtitleSize = size }
    if let color { subtitleColor = color }
    if let opacity { subtitleOpacity = opacity }
    subtitleLabel.font = .boldSystemFont(ofSize: subtitleSize == "small" ? 14 : subtitleSize == "large" ? 21 : subtitleSize == "xlarge" ? 25 : 17)
    subtitleLabel.textColor = subtitleColor == "yellow" ? .yellow : subtitleColor == "cyan" ? .cyan : .white
    subtitleLabel.backgroundColor = UIColor.black.withAlphaComponent(CGFloat(subtitleOpacity) / 100.0)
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
    // Prop order is not guaranteed: if url loaded before isLive arrived,
    // reload so live buffer/UA/stall config actually applies.
    if live == isLiveMode { return }
    isLiveMode = live
    if currentUrl != nil { scheduleLoad() }
  }

  func setLite(_ lite: Bool) {
    if lite == isLiteMode { return }
    isLiteMode = lite
    if currentUrl != nil { scheduleLoad() }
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
      } else if pip.isPictureInPicturePossible {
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
          var target = max(0, cur + deltaMs / 1000.0)
          // Live HLS: clamp inside the seekable DVR window — seeking before
          // it (or past the live edge) with zero tolerance just stalls.
          if let range = av.currentItem?.seekableTimeRanges.last?.timeRangeValue {
            let start = CMTimeGetSeconds(range.start)
            let end = CMTimeGetSeconds(CMTimeRangeGetEnd(range))
            if start.isFinite && end.isFinite && end > start {
              target = min(max(target, start), max(start, end - 0.5))
            }
          }
          let t = CMTime(seconds: target, preferredTimescale: 600)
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
          av.play()
          self.audioPlayer?.play()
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
        av.play()
        self.audioPlayer?.play()
      case "speed":
        if let spd = Float(parts.dropFirst().first ?? "") {
          let clamped = min(max(spd, 0.5), 2.5)
          av.rate = clamped
          self.audioPlayer?.rate = clamped
        }
      case "selectAudio", "selectSubtitle":
        let characteristic: AVMediaCharacteristic = parts.first == "selectAudio" ? .audible : .legible
        guard let item = av.currentItem,
              let group = item.asset.mediaSelectionGroup(forMediaCharacteristic: characteristic) else { return }
        if parts.count > 1 && parts[1] == "off" {
          item.select(nil, in: group)
        } else if parts.count > 2, let idx = Int(parts[2]), group.options.indices.contains(idx) {
          item.select(group.options[idx], in: group)
        }
        self.emitTracks()
      default:
        break
      }
    }
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
    if Thread.isMainThread {
      tearDown()
    } else {
      DispatchQueue.main.async { [player, audioPlayer, playerLayer] in
        audioPlayer?.pause()
        player?.pause()
        playerLayer.player = nil
      }
    }
  }
}

final class BhavinVoiceSearch {
  static let shared = BhavinVoiceSearch()
  private var engine: AVAudioEngine?
  private var task: SFSpeechRecognitionTask?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var finish: ((String) -> Void)?
  private var timeout: DispatchWorkItem?
  private var best = ""

  func start(prompt: String?, completion: @escaping (String) -> Void) {
    stop(result: "")
    finish = completion
    best = ""
    SFSpeechRecognizer.requestAuthorization { [weak self] status in
      guard let self = self else { completion(""); return }
      guard status == .authorized else { self.complete(""); return }
      AVAudioSession.sharedInstance().requestRecordPermission { granted in
        guard granted else { self.complete(""); return }
        DispatchQueue.main.async { self.begin() }
      }
    }
  }

  private func begin() {
    guard let recognizer = SFSpeechRecognizer(locale: Locale.current), recognizer.isAvailable else {
      complete(""); return
    }
    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.record, mode: .measurement, options: .duckOthers)
      try session.setActive(true, options: .notifyOthersOnDeactivation)
    } catch { complete(""); return }

    let req = SFSpeechAudioBufferRecognitionRequest()
    req.shouldReportPartialResults = true
    request = req
    let eng = AVAudioEngine()
    engine = eng
    let input = eng.inputNode
    let format = input.outputFormat(forBus: 0)
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
      self?.request?.append(buffer)
    }
    eng.prepare()
    do { try eng.start() } catch { complete(""); return }

    task = recognizer.recognitionTask(with: req) { [weak self] result, error in
      guard let self = self else { return }
      if let result = result {
        self.best = result.bestTranscription.formattedString
        if result.isFinal { self.complete(self.best); return }
      }
      if error != nil { self.complete(self.best) }
    }
    let work = DispatchWorkItem { [weak self] in self?.complete(self?.best ?? "") }
    timeout = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 8, execute: work)
  }

  private func complete(_ result: String) {
    let cb = finish
    finish = nil
    stop(result: nil)
    DispatchQueue.main.async { cb?(result) }
  }

  private func stop(result: String?) {
    timeout?.cancel(); timeout = nil
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop(); engine = nil
    request?.endAudio(); request = nil
    task?.cancel(); task = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    if let result = result, let cb = finish {
      finish = nil
      DispatchQueue.main.async { cb(result) }
    }
  }
}

public class BhavinPlayerModule: Module {
  private weak var activeView: BhavinIosMediaPlayerView?

  public func definition() -> ModuleDefinition {
    Name("BhavinPlayer")

    Function("enterPipMode") { (_ aspectW: Int, _ aspectH: Int) -> Bool in
      return self.activeView?.enterPip() ?? false
    }

    AsyncFunction("startVoiceSearchAsync") { (prompt: String?, promise: Promise) in
      BhavinVoiceSearch.shared.start(prompt: prompt) { text in
        promise.resolve(text)
      }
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
      Prop("preferHardwareVideo") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("videoHeightCap") { (_ view: BhavinIosMediaPlayerView, _ height: Double) in }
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
      Prop("manageAudioFocus") { (_ view: BhavinIosMediaPlayerView, _ enabled: Bool) in }
      Prop("startPositionMs") { (view: BhavinIosMediaPlayerView, ms: Double) in
        view.setStartPositionMs(ms)
      }
      Prop("subtitleUrl") { (view: BhavinIosMediaPlayerView, url: String?) in view.setSubtitleUrl(url) }
      Prop("subtitleSize") { (view: BhavinIosMediaPlayerView, size: String?) in view.setSubtitleStyle(size: size, color: nil, opacity: nil) }
      Prop("subtitleColor") { (view: BhavinIosMediaPlayerView, color: String?) in view.setSubtitleStyle(size: nil, color: color, opacity: nil) }
      Prop("subtitleBgOpacity") { (view: BhavinIosMediaPlayerView, opacity: Int) in view.setSubtitleStyle(size: nil, color: nil, opacity: opacity) }
      Prop("aspectMode") { (view: BhavinIosMediaPlayerView, mode: String?) in
        view.setAspectMode(mode)
      }
      Prop("preferHindiAudio") { (view: BhavinIosMediaPlayerView, enabled: Bool) in if enabled { view.setPreferredAudioLangs("hi,hin") } }
      Prop("preferredAudioLangs") { (view: BhavinIosMediaPlayerView, langs: String?) in view.setPreferredAudioLangs(langs) }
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
