package expo.modules.bhavinplayer

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.HttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

@UnstableApi
@SuppressLint("ViewConstructor")
class BhavinNativeMediaPlayerView(
  context: Context,
  appContext: AppContext
) : ExpoView(context, appContext) {

  val onPlayerEvent by EventDispatcher()

  private val mainHandler = Handler(Looper.getMainLooper())
  private var player: ExoPlayer? = null
  private var currentUrl: String? = null
  private var currentHeadersJson: String = "{}"
  private var currentSubUrl: String? = null
  private var currentSubLang: String = "en"
  private var isLiveMode: Boolean = false
  private var isLiteMode: Boolean = false
  private var isMuted: Boolean = false
  private var startPositionMs: Long = 0L
  private var lastCommand: String? = null
  private var aspectMode: String = "stretch"
  private var pinchZoomEnabled: Boolean = true
  private var zoomScale: Float = 1.0f

  private val playerView: PlayerView = PlayerView(context).apply {
    layoutParams = ViewGroup.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )
    useController = false
    setBackgroundColor(Color.BLACK)
    setShutterBackgroundColor(Color.BLACK)
    keepScreenOn = true
    resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
  }

  private val scaleDetector = ScaleGestureDetector(
    context,
    object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(detector: ScaleGestureDetector): Boolean {
        if (!pinchZoomEnabled) return false
        zoomScale = (zoomScale * detector.scaleFactor).coerceIn(1.0f, 3.0f)
        playerView.scaleX = zoomScale
        playerView.scaleY = zoomScale
        return true
      }
    }
  )

  private val tapDetector = GestureDetector(
    context,
    object : GestureDetector.SimpleOnGestureListener() {
      override fun onDoubleTap(e: MotionEvent): Boolean {
        if (!pinchZoomEnabled) return false
        if (zoomScale > 1.06f) {
          zoomScale = 1.0f
          playerView.scaleX = 1.0f
          playerView.scaleY = 1.0f
        } else {
          val nextMode = if (aspectMode == "fit") "stretch" else "fit"
          setAspectMode(nextMode)
          emitEvent(JSONObject().put("type", "aspectChanged").put("mode", nextMode))
        }
        return true
      }
    }
  )

  private val progressTicker = object : Runnable {
    override fun run() {
      val p = player
      if (p != null) {
        val vf = p.videoFormat
        val payload = JSONObject().apply {
          put("type", "progress")
          put("positionMs", p.currentPosition.coerceAtLeast(0L))
          put("durationMs", if (p.duration == C.TIME_UNSET) 0L else p.duration.coerceAtLeast(0L))
          put("bufferedMs", p.bufferedPosition.coerceAtLeast(0L))
          put("isPlaying", p.isPlaying)
          put("isBuffering", p.playbackState == Player.STATE_BUFFERING)
          put("width", vf?.width ?: 0)
          put("height", vf?.height ?: 0)
          put("fps", if ((vf?.frameRate ?: -1f) > 0f) vf!!.frameRate.toDouble() else 0.0)
          put("bitrate", vf?.bitrate ?: 0)
        }
        emitEvent(payload)
      }
      mainHandler.postDelayed(this, 500L)
    }
  }

  init {
    setBackgroundColor(Color.BLACK)
    clipChildren = true
    addView(playerView)
  }

  private fun emitEvent(obj: JSONObject) {
    val s = obj.toString()
    post { onPlayerEvent(mapOf("data" to s)) }
  }

  fun applyCutoutFullscreen(enabled: Boolean) {
    post {
      try {
        val root = rootView ?: return@post
        val lp = root.layoutParams as? WindowManager.LayoutParams
        if (lp != null) {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            lp.layoutInDisplayCutoutMode = if (enabled) {
              WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            } else {
              WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
            }
          } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            lp.layoutInDisplayCutoutMode = if (enabled) {
              WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            } else {
              WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
            }
          }
          val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager
          wm?.updateViewLayout(root, lp)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val controller = root.windowInsetsController
          if (enabled) {
            controller?.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
            controller?.systemBarsBehavior =
              WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
          } else {
            controller?.show(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
          }
        }
      } catch (_: Throwable) {
      }
    }
  }

  private fun parseHeaders(): Map<String, String> {
    val map = mutableMapOf<String, String>()
    try {
      val obj = JSONObject(currentHeadersJson)
      val keys = obj.keys()
      while (keys.hasNext()) {
        val k = keys.next()
        val v = obj.optString(k, "")
        if (k.isNotBlank() && v.isNotBlank()) map[k] = v
      }
    } catch (_: Throwable) {
    }
    return map
  }

  private fun buildOrRebuildPlayer() {
    releasePlayerOnly()

    val headers = parseHeaders()
    val userAgent = headers["User-Agent"]
      ?: headers["user-agent"]
      ?: if (isLiveMode) {
        "IPTVSmartersPro/3.1.5.1 (Linux;Android 14) ExoPlayerLib/2.19.1"
      } else {
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) BhavinPlayer/2.0"
      }

    // Ultra-low-latency timeouts for rapid live failover & fast VOD seek
    val okClient = OkHttpClient.Builder()
      .connectTimeout(if (isLiveMode) 7 else 12, TimeUnit.SECONDS)
      .readTimeout(if (isLiveMode) 12 else 25, TimeUnit.SECONDS)
      .followRedirects(true)
      .followSslRedirects(true)
      .retryOnConnectionFailure(true)
      .build()

    val dsFactory = OkHttpDataSource.Factory(okClient)
      .setUserAgent(userAgent)
    if (headers.isNotEmpty()) {
      dsFactory.setDefaultRequestProperties(headers)
    }

    val loadControl = if (isLiteMode) {
      // Lean low-RAM buffer engineered for 6 simultaneous Multiview streams
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(750, 6000, 300, 600)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    } else if (isLiveMode) {
      // Ultra-low-latency Live TV with 2-minute live timeshift/rewind back-buffer!
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(1000, 15000, 350, 750)
        .setBackBuffer(120_000, true)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    } else {
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(2500, 35000, 700, 1500)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    }

    val renderersFactory = DefaultRenderersFactory(context)
      .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER)
      .setEnableDecoderFallback(true)

    val audioAttrs = AudioAttributes.Builder()
      .setUsage(C.USAGE_MEDIA)
      .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
      .build()

    // Instant fail on HTTP 401/403/404/410/451/5xx so backup/channel switch takes <300ms!
    val loadErrorPolicy = object : DefaultLoadErrorHandlingPolicy(if (isLiveMode) 1 else 2) {
      override fun getRetryDelayMsFor(
        loadErrorInfo: LoadErrorHandlingPolicy.LoadErrorInfo
      ): Long {
        val ex = loadErrorInfo.exception
        if (ex is HttpDataSource.InvalidResponseCodeException) {
          val code = ex.responseCode
          if (code == 401 || code == 403 || code == 404 || code == 410 || code == 451 || code >= 500) {
            return C.TIME_UNSET
          }
        }
        return if (isLiveMode) 350L else super.getRetryDelayMsFor(loadErrorInfo)
      }
    }

    val mediaSourceFactory = DefaultMediaSourceFactory(dsFactory)
      .setLoadErrorHandlingPolicy(loadErrorPolicy)

    val exo = ExoPlayer.Builder(context, renderersFactory)
      .setMediaSourceFactory(mediaSourceFactory)
      .setLoadControl(loadControl)
      .setAudioAttributes(audioAttrs, !isMuted && !isLiteMode)
      .setHandleAudioBecomingNoisy(!isMuted && !isLiteMode)
      .build()

    if (isLiteMode) {
      // Cap adaptive multiview streams to 540p30 so 6 concurrent players run smoothly
      exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
        .setMaxVideoSize(960, 540)
        .setMaxVideoFrameRate(30)
        .build()
    }

    exo.volume = if (isMuted) 0f else 1f
    exo.addListener(object : Player.Listener {
      override fun onTracksChanged(tracks: Tracks) {
        emitTracks(tracks)
      }

      override fun onPlaybackStateChanged(playbackState: Int) {
        val stateName = when (playbackState) {
          Player.STATE_IDLE -> "idle"
          Player.STATE_BUFFERING -> "buffering"
          Player.STATE_READY -> "ready"
          Player.STATE_ENDED -> "ended"
          else -> "unknown"
        }
        emitEvent(JSONObject().put("type", "state").put("state", stateName))
      }

      override fun onPlayerError(error: PlaybackException) {
        var httpStatus = 0
        var cur: Throwable? = error
        var depth = 0
        while (cur != null && depth < 6) {
          if (cur is HttpDataSource.InvalidResponseCodeException) {
            httpStatus = cur.responseCode
            break
          }
          cur = cur.cause
          depth += 1
        }
        emitEvent(
          JSONObject()
            .put("type", "error")
            .put("code", error.errorCodeName)
            .put("httpStatus", httpStatus)
            .put("message", error.message ?: "Playback error")
        )
      }
    })

    player = exo
    playerView.player = exo
    mainHandler.removeCallbacks(progressTicker)
    mainHandler.post(progressTicker)
  }

  private fun emitTracks(tracks: Tracks) {
    val audioArr = JSONArray()
    val videoArr = JSONArray()
    val subArr = JSONArray()

    for (gIdx in 0 until tracks.groups.size) {
      val group = tracks.groups[gIdx]
      when (group.type) {
        C.TRACK_TYPE_AUDIO -> {
          for (tIdx in 0 until group.length) {
            val fmt = group.getTrackFormat(tIdx)
            val lang = fmt.language ?: "und"
            val ch = if (fmt.channelCount > 0) "${fmt.channelCount}ch" else ""
            val codec = (fmt.codecs ?: fmt.sampleMimeType ?: "").substringAfter("/")
            val label = buildString {
              append(fmt.label ?: lang.uppercase())
              if (ch.isNotEmpty()) append(" · ").append(ch)
              if (codec.isNotEmpty()) append(" · ").append(codec.uppercase())
            }
            audioArr.put(
              JSONObject()
                .put("groupIndex", gIdx)
                .put("trackIndex", tIdx)
                .put("language", lang)
                .put("label", label)
                .put("selected", group.isTrackSelected(tIdx))
            )
          }
        }
        C.TRACK_TYPE_VIDEO -> {
          for (tIdx in 0 until group.length) {
            val fmt = group.getTrackFormat(tIdx)
            val h = fmt.height
            val w = fmt.width
            val fps = if (fmt.frameRate > 0f) "${fmt.frameRate.toInt()}fps" else ""
            val label = buildString {
              if (h > 0) append("${h}p") else append("Video ${tIdx + 1}")
              if (w > 0 && h > 0) append(" (${w}x${h})")
              if (fps.isNotEmpty()) append(" · ").append(fps)
            }
            videoArr.put(
              JSONObject()
                .put("groupIndex", gIdx)
                .put("trackIndex", tIdx)
                .put("width", w)
                .put("height", h)
                .put("bitrate", fmt.bitrate)
                .put("label", label)
                .put("selected", group.isTrackSelected(tIdx))
            )
          }
        }
        C.TRACK_TYPE_TEXT -> {
          for (tIdx in 0 until group.length) {
            val fmt = group.getTrackFormat(tIdx)
            val lang = fmt.language ?: "und"
            val label = fmt.label ?: lang.uppercase()
            subArr.put(
              JSONObject()
                .put("groupIndex", gIdx)
                .put("trackIndex", tIdx)
                .put("language", lang)
                .put("label", label)
                .put("selected", group.isTrackSelected(tIdx))
            )
          }
        }
      }
    }

    emitEvent(
      JSONObject()
        .put("type", "tracks")
        .put("audio", audioArr)
        .put("video", videoArr)
        .put("subtitles", subArr)
    )
  }

  private fun loadCurrentMedia() {
    val u = currentUrl ?: return
    if (u.isBlank()) return
    if (player == null) buildOrRebuildPlayer()
    val exo = player ?: return

    val itemBuilder = MediaItem.Builder().setUri(Uri.parse(u))
    val sub = currentSubUrl
    if (!sub.isNullOrBlank()) {
      val mime = when {
        sub.contains(".vtt", ignoreCase = true) -> MimeTypes.TEXT_VTT
        sub.contains(".ass", ignoreCase = true) || sub.contains(".ssa", ignoreCase = true) -> MimeTypes.TEXT_SSA
        else -> MimeTypes.APPLICATION_SUBRIP
      }
      val subCfg = MediaItem.SubtitleConfiguration.Builder(Uri.parse(sub))
        .setMimeType(mime)
        .setLanguage(currentSubLang)
        .setSelectionFlags(C.SELECTION_FLAG_DEFAULT)
        .build()
      itemBuilder.setSubtitleConfigurations(listOf(subCfg))
    }

    exo.setMediaItem(itemBuilder.build(), if (!isLiveMode && startPositionMs > 0) startPositionMs else C.TIME_UNSET)
    exo.prepare()
    exo.playWhenReady = true
  }

  fun setSourceUrl(url: String?) {
    if (url.isNullOrBlank() || url == currentUrl) return
    currentUrl = url
    loadCurrentMedia()
  }

  fun setHeadersJson(json: String?) {
    val next = json ?: "{}"
    if (next == currentHeadersJson) return
    currentHeadersJson = next
    if (!currentUrl.isNullOrBlank()) {
      buildOrRebuildPlayer()
      loadCurrentMedia()
    }
  }

  fun setLive(live: Boolean) {
    if (live == isLiveMode) return
    isLiveMode = live
    if (!currentUrl.isNullOrBlank()) {
      buildOrRebuildPlayer()
      loadCurrentMedia()
    }
  }

  fun setLiteMode(lite: Boolean) {
    if (lite == isLiteMode) return
    isLiteMode = lite
    if (!currentUrl.isNullOrBlank()) {
      buildOrRebuildPlayer()
      loadCurrentMedia()
    }
  }

  fun setMuted(muted: Boolean) {
    isMuted = muted
    player?.volume = if (muted) 0f else 1f
  }

  fun setStartPositionMs(ms: Double) {
    startPositionMs = ms.toLong().coerceAtLeast(0L)
    val exo = player
    if (exo != null && !isLiveMode && startPositionMs > 1000L && exo.currentPosition < 1000L) {
      exo.seekTo(startPositionMs)
    }
  }

  fun setExternalSubtitle(url: String?, lang: String?) {
    val changed = url != currentSubUrl || (lang ?: "en") != currentSubLang
    currentSubUrl = url
    currentSubLang = lang ?: "en"
    if (changed && !currentUrl.isNullOrBlank()) {
      val resumePos = player?.currentPosition ?: 0L
      startPositionMs = if (!isLiveMode && resumePos > 1000L) resumePos else 0L
      loadCurrentMedia()
    }
  }

  fun setAspectMode(mode: String?) {
    aspectMode = mode ?: "stretch"
    zoomScale = 1.0f
    playerView.scaleX = 1.0f
    playerView.scaleY = 1.0f
    playerView.resizeMode = when (aspectMode) {
      "fit" -> AspectRatioFrameLayout.RESIZE_MODE_FIT
      "zoom" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
      else -> AspectRatioFrameLayout.RESIZE_MODE_FILL
    }
  }

  fun setPinchZoom(enabled: Boolean) {
    pinchZoomEnabled = enabled
  }

  fun runCommand(cmd: String?) {
    if (cmd.isNullOrBlank() || cmd == lastCommand) return
    lastCommand = cmd
    val body = cmd.substringAfter(':', cmd)
    val parts = body.split(':')
    val action = parts.getOrNull(0) ?: return
    val exo = player ?: return

    mainHandler.post {
      when (action) {
        "play" -> exo.playWhenReady = true
        "pause" -> exo.playWhenReady = false
        "seek" -> {
          val ms = parts.getOrNull(1)?.toLongOrNull() ?: return@post
          exo.seekTo(ms.coerceAtLeast(0L))
        }
        "seekBy" -> {
          val delta = parts.getOrNull(1)?.toLongOrNull() ?: return@post
          val nextPos = (exo.currentPosition + delta).coerceAtLeast(0L)
          exo.seekTo(nextPos)
        }
        "liveEdge" -> {
          exo.seekToDefaultPosition()
        }
        "speed" -> {
          val spd = parts.getOrNull(1)?.toFloatOrNull()?.coerceIn(0.5f, 2.5f) ?: 1.0f
          exo.playbackParameters = PlaybackParameters(spd)
        }
        "reload" -> {
          buildOrRebuildPlayer()
          loadCurrentMedia()
        }
        "selectAudio" -> {
          val gIdx = parts.getOrNull(1)?.toIntOrNull() ?: return@post
          val tIdx = parts.getOrNull(2)?.toIntOrNull() ?: return@post
          val groups = exo.currentTracks.groups
          if (gIdx in 0 until groups.size) {
            exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
              .clearOverridesOfType(C.TRACK_TYPE_AUDIO)
              .addOverride(TrackSelectionOverride(groups[gIdx].mediaTrackGroup, tIdx))
              .build()
          }
        }
        "selectVideo" -> {
          val arg = parts.getOrNull(1) ?: return@post
          if (arg == "auto") {
            exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
              .clearOverridesOfType(C.TRACK_TYPE_VIDEO)
              .build()
          } else {
            val gIdx = arg.toIntOrNull() ?: return@post
            val tIdx = parts.getOrNull(2)?.toIntOrNull() ?: return@post
            val groups = exo.currentTracks.groups
            if (gIdx in 0 until groups.size) {
              exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
                .clearOverridesOfType(C.TRACK_TYPE_VIDEO)
                .addOverride(TrackSelectionOverride(groups[gIdx].mediaTrackGroup, tIdx))
                .build()
            }
          }
        }
        "selectSubtitle" -> {
          val arg = parts.getOrNull(1) ?: return@post
          if (arg == "off") {
            exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
              .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
              .build()
          } else {
            val gIdx = arg.toIntOrNull() ?: return@post
            val tIdx = parts.getOrNull(2)?.toIntOrNull() ?: return@post
            val groups = exo.currentTracks.groups
            if (gIdx in 0 until groups.size) {
              exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                .clearOverridesOfType(C.TRACK_TYPE_TEXT)
                .addOverride(TrackSelectionOverride(groups[gIdx].mediaTrackGroup, tIdx))
                .build()
            }
          }
        }
      }
    }
  }

  override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
    if (pinchZoomEnabled) {
      scaleDetector.onTouchEvent(ev)
      tapDetector.onTouchEvent(ev)
      if (ev.pointerCount >= 2 || scaleDetector.isInProgress) {
        parent?.requestDisallowInterceptTouchEvent(true)
        return true
      }
    }
    return super.onInterceptTouchEvent(ev)
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (pinchZoomEnabled) {
      scaleDetector.onTouchEvent(event)
      tapDetector.onTouchEvent(event)
      return true
    }
    return super.onTouchEvent(event)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (aspectMode != "fit") {
      applyCutoutFullscreen(true)
    }
  }

  private fun releasePlayerOnly() {
    mainHandler.removeCallbacks(progressTicker)
    try {
      playerView.player = null
      player?.release()
    } catch (_: Throwable) {
    }
    player = null
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    releasePlayerOnly()
  }
}

@UnstableApi
class BhavinPlayerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BhavinPlayer")

    View(BhavinNativeMediaPlayerView::class) {
      Events("onPlayerEvent")

      Prop("url") { view: BhavinNativeMediaPlayerView, url: String? ->
        view.setSourceUrl(url)
      }

      Prop("headersJson") { view: BhavinNativeMediaPlayerView, json: String? ->
        view.setHeadersJson(json)
      }

      Prop("isLive") { view: BhavinNativeMediaPlayerView, live: Boolean ->
        view.setLive(live)
      }

      Prop("liteMode") { view: BhavinNativeMediaPlayerView, lite: Boolean ->
        view.setLiteMode(lite)
      }

      Prop("muted") { view: BhavinNativeMediaPlayerView, muted: Boolean ->
        view.setMuted(muted)
      }

      Prop("startPositionMs") { view: BhavinNativeMediaPlayerView, ms: Double ->
        view.setStartPositionMs(ms)
      }

      Prop("subtitleUrl") { view: BhavinNativeMediaPlayerView, url: String? ->
        view.setExternalSubtitle(url, "en")
      }

      Prop("aspectMode") { view: BhavinNativeMediaPlayerView, mode: String? ->
        view.setAspectMode(mode)
      }

      Prop("pinchZoomEnabled") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setPinchZoom(enabled)
      }

      Prop("command") { view: BhavinNativeMediaPlayerView, cmd: String? ->
        view.runCommand(cmd)
      }

      Prop("cutoutFullscreen") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.applyCutoutFullscreen(enabled)
      }
    }
  }
}
