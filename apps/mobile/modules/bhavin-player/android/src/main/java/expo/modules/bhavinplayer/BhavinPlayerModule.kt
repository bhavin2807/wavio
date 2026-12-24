package expo.modules.bhavinplayer

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.media.MediaCodecList
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.speech.RecognizerIntent
import android.util.Rational
import android.util.TypedValue
import android.view.GestureDetector
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.HttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.SeekParameters
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.MergingMediaSource
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.exoplayer.video.VideoFrameMetadataListener
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.PlayerView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import io.github.anilbeesetti.nextlib.media3ext.ffdecoder.NextRenderersFactory
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

private val BUNDLED_VIDEO_MIMES = setOf(
  MimeTypes.VIDEO_H264,
  MimeTypes.VIDEO_H265,
  MimeTypes.VIDEO_VP8,
  MimeTypes.VIDEO_VP9
)

private val BUNDLED_SOFTWARE_CODECS = setOf("avc", "hevc", "vp9")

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
  private var currentAudioTrackUrl: String? = null
  private var currentHeadersJson: String = "{}"
  private var currentSubUrl: String? = null
  private var currentSubLang: String = "en"
  private var isLiveMode: Boolean = false
  private var isLiteMode: Boolean = false
  private var isUltraLiteMode: Boolean = false
  private var afrEnabled: Boolean = true
  private var isMuted: Boolean = false
  private var manageAudioFocus: Boolean = true
  private var subtitleSize: String = "medium"
  private var subtitleColor: String = "white"
  private var subtitleBgOpacity: Int = 55
  private var startPositionMs: Long = 0L
  private var lastCommand: String? = null
  private var aspectMode: String = "stretch"
  private var preferHindiAudio: Boolean = true
  private var preferredAudioLangs: List<String> = listOf("gu", "guj", "hi", "hin", "en")
  private var preferHardwareVideo: Boolean = false
  private var videoHeightCap: Int = 0
  private var pinchZoomEnabled: Boolean = true
  private var zoomScale: Float = 1.0f
  private var userPaused: Boolean = false
  private var userPausedAtMs: Long = 0L
  private var lastSyncHardSeekAt: Long = 0L
  private var lastSyncRate: Float = 1.0f
  private var lastSyncDriftMs: Long = 0L
  private var pendingNeedsRebuild: Boolean = false
  // Last rendered video frame (decoder-stall detection): audio can keep
  // playing over a frozen picture with position advancing and no error /
  // buffering event, so JS needs frame advance, not just position.
  // Written on the playback thread, read by the progress ticker.
  @Volatile private var lastVideoFramePtsMs: Long = -1L
  @Volatile private var lastVideoFrameAtMs: Long = 0L

  private val pendingLoadRunnable = Runnable {
    if (currentUrl.isNullOrBlank()) return@Runnable
    if (pendingNeedsRebuild || player == null) {
      pendingNeedsRebuild = false
      buildOrRebuildPlayer()
    }
    loadCurrentMedia()
  }

  private fun scheduleLoad(rebuild: Boolean = false) {
    if (rebuild) pendingNeedsRebuild = true
    mainHandler.removeCallbacks(pendingLoadRunnable)
    mainHandler.post(pendingLoadRunnable)
  }

  private val measureAndLayout = Runnable {
    if (width > 0 && height > 0) {
      measure(
        MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
      )
      layout(left, top, right, bottom)
    }
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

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
          put("playWhenReady", p.playWhenReady)
          // Live timeshift: raw MPEG-TS windows are NOT seekable in ExoPlayer
          // (seekTo is dropped / resets to the live edge); HLS windows are.
          // JS uses this to explain instead of silently doing nothing.
          put("seekable", p.isCurrentWindowSeekable)
          put(
            "liveOffsetMs",
            if (p.currentLiveOffset == C.TIME_UNSET) -1L else p.currentLiveOffset
          )
          put("isBuffering", p.playbackState == Player.STATE_BUFFERING)
          put("videoFrameMs", lastVideoFramePtsMs)
          put(
            "videoFrameAgeMs",
            if (lastVideoFrameAtMs > 0L) System.currentTimeMillis() - lastVideoFrameAtMs else -1L
          )
          put("width", vf?.width ?: 0)
          put("height", vf?.height ?: 0)
          put("fps", if ((vf?.frameRate ?: -1f) > 0f) vf!!.frameRate.toDouble() else 0.0)
          put("bitrate", vf?.bitrate ?: 0)
          put("driftMs", lastSyncDriftMs)
        }
        emitEvent(payload)
      }
      mainHandler.postDelayed(this, 350L)
    }
  }

  init {
    setBackgroundColor(Color.BLACK)
    clipChildren = true
    isFocusable = true
    isFocusableInTouchMode = true
    descendantFocusability = ViewGroup.FOCUS_BEFORE_DESCENDANTS
    addView(playerView)
  }

  // Android TV remote inside the fullscreen Modal Dialog: keys land on this
  // focused view, so hand them to the native TV engine using this Dialog's
  // own root (no hidden WindowManagerGlobal reflection needed).
  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (BhavinTvRemoteHelper.handleViewKeyEvent(this, event)) return true
    return super.dispatchKeyEvent(event)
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

  private var lastMediaSourceFactory: DefaultMediaSourceFactory? = null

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

    val loadControl = if (isUltraLiteMode) {
      // Ultra-lean RAM buffer engineered for 9-Screen Studio Multiview (3x3)
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(500, 4500, 250, 500)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    } else if (isLiteMode) {
      // Lean low-RAM buffer engineered for 4-6 simultaneous Multiview streams
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(750, 6000, 300, 600)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    } else if (isLiveMode) {
      // Live TV timeshift: 60s forward buffer so pausing keeps downloading
      // (a 15s cap meant resume after a short pause hit a dead/stale socket
      // and the JS watchdog failed over to a backup/next channel), plus a
      // 60s back-buffer for instant seek-back inside the HLS window.
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(1000, 60_000, 350, 750)
        .setBackBuffer(60_000, true)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    } else {
      DefaultLoadControl.Builder()
        .setBufferDurationsMs(10000, 50000, 1000, 2000)
        .setPrioritizeTimeOverSizeThresholds(true)
        .build()
    }

    val hardwareVideoSelector = MediaCodecSelector { mimeType, requiresSecureDecoder, requiresTunnelingDecoder ->
      val decoders = MediaCodecSelector.DEFAULT.getDecoderInfos(
        mimeType,
        requiresSecureDecoder,
        requiresTunnelingDecoder
      )
      if (!BUNDLED_VIDEO_MIMES.contains(mimeType)) {
        decoders
      } else {
        decoders.filter { it.hardwareAccelerated }
      }
    }

    val renderersFactory = NextRenderersFactory(context)
      .setMediaCodecSelector(hardwareVideoSelector)
      .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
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
    lastMediaSourceFactory = mediaSourceFactory

    val useAudioFocus = manageAudioFocus && !isMuted && !isLiteMode && !isUltraLiteMode
    val exo = ExoPlayer.Builder(context, renderersFactory)
      .setMediaSourceFactory(mediaSourceFactory)
      .setLoadControl(loadControl)
      .setAudioAttributes(audioAttrs, useAudioFocus)
      .setHandleAudioBecomingNoisy(useAudioFocus)
      .build()

    if (!isLiveMode) {
      exo.setSeekParameters(SeekParameters.EXACT)
    }

    // TiviMate Auto Frame Rate (AFR) seamless display matching (24/50/60Hz)
    exo.videoChangeFrameRateStrategy = if (afrEnabled && !isLiteMode && !isUltraLiteMode) {
      C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_ONLY_IF_SEAMLESS
    } else {
      C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_OFF
    }

    val tParamsBuilder = exo.trackSelectionParameters.buildUpon()
    if (preferHindiAudio && preferredAudioLangs.isNotEmpty()) {
      tParamsBuilder.setPreferredAudioLanguages(*preferredAudioLangs.toTypedArray())
    }
    if (isUltraLiteMode) {
      // Cap adaptive studio multiview streams to 360p25 so 9 concurrent screens stay fluid
      tParamsBuilder
        .setMaxVideoSize(640, 360)
        .setMaxVideoFrameRate(25)
    } else if (isLiteMode) {
      // Cap adaptive multiview streams to 540p30 so 6 concurrent players run smoothly
      tParamsBuilder
        .setMaxVideoSize(960, 540)
        .setMaxVideoFrameRate(30)
    } else {
      applyVideoPreferences(tParamsBuilder)
    }
    exo.trackSelectionParameters = tParamsBuilder.build()
    exo.videoScalingMode = if (aspectMode == "zoom") {
      C.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING
    } else {
      C.VIDEO_SCALING_MODE_SCALE_TO_FIT
    }

    exo.volume = if (isMuted) 0f else 1f
    // Throttled to ~4/s: JS only needs "frames still advancing", and this
    // callback runs per rendered frame on the playback thread. Note it
    // only fires for the default MediaCodec renderer; if an extension
    // renderer wins, no frames are reported and JS skips the frame check
    // (frameSeen stays false) rather than false-triggering.
    exo.setVideoFrameMetadataListener(object : VideoFrameMetadataListener {
      override fun onVideoFrameAboutToBeRendered(
        presentationTimeUs: Long,
        releaseTimeNs: Long,
        format: Format,
        mediaFormat: MediaFormat?
      ) {
        val now = System.currentTimeMillis()
        if (now - lastVideoFrameAtMs >= 250L) {
          lastVideoFrameAtMs = now
          lastVideoFramePtsMs = presentationTimeUs / 1000L
        }
      }
    })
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
    applySubtitleStyle()
    mainHandler.removeCallbacks(progressTicker)
    mainHandler.post(progressTicker)
  }

  private fun applyAutoFrameRate(fps: Float) {
    if (!afrEnabled || isLiteMode || isUltraLiteMode || fps < 20f || fps > 125f) return
    val act = appContext.currentActivity ?: return
    act.runOnUiThread {
      try {
        val lp = act.window.attributes
        if (lp.preferredRefreshRate != fps) {
          lp.preferredRefreshRate = fps
          act.window.attributes = lp
        }
      } catch (_: Throwable) {
      }
    }
  }

  private fun applySubtitleStyle() {
    val subView = playerView.subtitleView ?: return
    val fg = when (subtitleColor.lowercase()) {
      "yellow" -> Color.rgb(255, 232, 85)
      "cyan" -> Color.rgb(103, 232, 249)
      else -> Color.WHITE
    }
    val alpha = ((subtitleBgOpacity.coerceIn(0, 100) * 255) / 100)
    val bg = Color.argb(alpha, 0, 0, 0)
    val style = CaptionStyleCompat(
      fg,
      bg,
      Color.TRANSPARENT,
      CaptionStyleCompat.EDGE_TYPE_OUTLINE,
      Color.BLACK,
      Typeface.DEFAULT_BOLD
    )
    val sp = when (subtitleSize.lowercase()) {
      "small" -> 15f
      "large" -> 24f
      "xlarge" -> 30f
      else -> 19f
    }
    subView.setApplyEmbeddedStyles(false)
    subView.setStyle(style)
    subView.setFixedTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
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
            if (group.isTrackSelected(tIdx) && fmt.frameRate > 0f) {
              applyAutoFrameRate(fmt.frameRate)
            }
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
    if (isLiveMode && !isLiteMode && !isUltraLiteMode) {
      // Timeshift must stick: default live config speed-adjusts (0.97-1.03x)
      // back to the target offset and force-seeks to the live edge once the
      // offset exceeds maxOffset, undoing pause/rewind. Pin speed to 1x and
      // allow up to 10 minutes behind live; "● LIVE" rejoins the edge.
      itemBuilder.setLiveConfiguration(
        MediaItem.LiveConfiguration.Builder()
          .setTargetOffsetMs(15_000)
          .setMinOffsetMs(6_000)
          .setMaxOffsetMs(600_000)
          .setMinPlaybackSpeed(1.0f)
          .setMaxPlaybackSpeed(1.0f)
          .build()
      )
    }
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

    userPaused = false
    userPausedAtMs = 0L
    lastVideoFramePtsMs = -1L
    lastVideoFrameAtMs = 0L
    val startPos = if (!isLiveMode && startPositionMs > 0) startPositionMs else C.TIME_UNSET
    val videoItem = itemBuilder.build()
    val audUrl = currentAudioTrackUrl
    val msf = lastMediaSourceFactory
    if (!audUrl.isNullOrBlank() && msf != null) {
      val videoSrc = msf.createMediaSource(videoItem)
      val audioSrc = msf.createMediaSource(MediaItem.fromUri(Uri.parse(audUrl)))
      val merged = MergingMediaSource(videoSrc, audioSrc)
      if (startPos != C.TIME_UNSET) {
        exo.setMediaSource(merged, startPos)
      } else {
        exo.setMediaSource(merged)
      }
    } else if (startPos != C.TIME_UNSET) {
      exo.setMediaItem(videoItem, startPos)
    } else {
      exo.setMediaItem(videoItem)
    }
    exo.prepare()
    exo.playWhenReady = true
  }

  fun setSourceUrl(url: String?) {
    if (url.isNullOrBlank() || url == currentUrl) return
    currentUrl = url
    scheduleLoad(rebuild = false)
  }

  fun setAudioTrackUrl(url: String?) {
    val next = if (url.isNullOrBlank()) null else url
    if (next == currentAudioTrackUrl) return
    currentAudioTrackUrl = next
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = false)
    }
  }

  fun setHeadersJson(json: String?) {
    val next = json ?: "{}"
    if (next == currentHeadersJson) return
    currentHeadersJson = next
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = true)
    }
  }

  fun setLive(live: Boolean) {
    if (live == isLiveMode) return
    isLiveMode = live
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = true)
    }
  }

  fun setLiteMode(lite: Boolean) {
    if (lite == isLiteMode) return
    isLiteMode = lite
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = true)
    }
  }

  fun setUltraLite(ultra: Boolean) {
    if (ultra == isUltraLiteMode) return
    isUltraLiteMode = ultra
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = true)
    }
  }

  fun setAfrEnabled(enabled: Boolean) {
    afrEnabled = enabled
    player?.videoChangeFrameRateStrategy = if (enabled && !isLiteMode && !isUltraLiteMode) {
      C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_ONLY_IF_SEAMLESS
    } else {
      C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_OFF
    }
  }

  fun setSubtitleSize(size: String?) {
    subtitleSize = size ?: "medium"
    applySubtitleStyle()
  }

  fun setSubtitleColor(color: String?) {
    subtitleColor = color ?: "white"
    applySubtitleStyle()
  }

  fun setSubtitleBgOpacity(opacity: Int) {
    subtitleBgOpacity = opacity
    applySubtitleStyle()
  }

  fun setMuted(muted: Boolean) {
    isMuted = muted
    player?.volume = if (muted) 0f else 1f
  }

  fun setManageAudioFocus(enabled: Boolean) {
    if (enabled == manageAudioFocus) return
    manageAudioFocus = enabled
    if (!currentUrl.isNullOrBlank()) {
      scheduleLoad(rebuild = true)
    }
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

  fun setPreferHindiAudio(enabled: Boolean) {
    preferHindiAudio = enabled
    player?.let { exo ->
      val b = exo.trackSelectionParameters.buildUpon()
      if (enabled && preferredAudioLangs.isNotEmpty()) {
        b.setPreferredAudioLanguages(*preferredAudioLangs.toTypedArray())
      } else {
        b.setPreferredAudioLanguages()
      }
      exo.trackSelectionParameters = b.build()
    }
  }

  fun setPreferredAudioLangs(langsCsv: String?) {
    val raw = (langsCsv ?: "").split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }
    val expanded = mutableListOf<String>()
    for (c in raw) {
      when (c) {
        "gu" -> { expanded.add("gu"); expanded.add("guj") }
        "hi" -> { expanded.add("hi"); expanded.add("hin") }
        "kn" -> { expanded.add("kn"); expanded.add("kan") }
        "bho" -> { expanded.add("bho"); expanded.add("bih"); expanded.add("hi"); expanded.add("hin") }
        "pa" -> { expanded.add("pa"); expanded.add("pan") }
        "ta" -> { expanded.add("ta"); expanded.add("tam") }
        "te" -> { expanded.add("te"); expanded.add("tel") }
        "mr" -> { expanded.add("mr"); expanded.add("mar") }
        "en" -> { expanded.add("en"); expanded.add("eng") }
        else -> expanded.add(c)
      }
    }
    if (expanded.isEmpty()) {
      expanded.addAll(listOf("gu", "guj", "hi", "hin", "en"))
    }
    preferredAudioLangs = expanded.distinct()
    player?.let { exo ->
      if (preferHindiAudio) {
        exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
          .setPreferredAudioLanguages(*preferredAudioLangs.toTypedArray())
          .build()
      }
    }
  }

  fun setAspectMode(mode: String?) {
    aspectMode = mode ?: "stretch"
    zoomScale = 1.0f
    playerView.scaleX = 1.0f
    playerView.scaleY = 1.0f
    val targetResize = when (aspectMode) {
      "fit" -> AspectRatioFrameLayout.RESIZE_MODE_FIT
      "zoom" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
      else -> AspectRatioFrameLayout.RESIZE_MODE_FILL
    }
    post {
      playerView.resizeMode = targetResize
      val contentFrame = playerView.findViewById<AspectRatioFrameLayout>(
        androidx.media3.ui.R.id.exo_content_frame
      )
      contentFrame?.resizeMode = targetResize
      player?.videoScalingMode = if (aspectMode == "zoom") {
        C.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING
      } else {
        C.VIDEO_SCALING_MODE_SCALE_TO_FIT
      }
      contentFrame?.requestLayout()
      playerView.requestLayout()
      measureAndLayout.run()
      invalidate()
    }
  }

  fun setPinchZoom(enabled: Boolean) {
    pinchZoomEnabled = enabled
  }

  private fun applyVideoPreferences(
    builder: TrackSelectionParameters.Builder,
    reset: Boolean = false
  ) {
    if (preferHardwareVideo) {
      builder.setPreferredVideoMimeTypes(
        MimeTypes.VIDEO_H264,
        MimeTypes.VIDEO_H265,
        MimeTypes.VIDEO_VP9,
        MimeTypes.VIDEO_AV1
      )
    } else if (reset) {
      builder.setPreferredVideoMimeTypes()
    }
    if (videoHeightCap > 0) {
      builder.setMaxVideoSize((videoHeightCap * 16) / 9, videoHeightCap)
    } else if (reset) {
      builder.setMaxVideoSize(Integer.MAX_VALUE, Integer.MAX_VALUE)
    }
  }

  private fun refreshVideoPreferences() {
    val exo = player ?: return
    val builder = exo.trackSelectionParameters.buildUpon()
    applyVideoPreferences(builder, reset = true)
    exo.trackSelectionParameters = builder.build()
  }

  fun setPreferHardwareVideo(enabled: Boolean) {
    if (enabled == preferHardwareVideo) return
    preferHardwareVideo = enabled
    refreshVideoPreferences()
  }

  fun setVideoHeightCap(height: Double) {
    val cap = height.toInt().coerceAtLeast(0)
    if (cap == videoHeightCap) return
    videoHeightCap = cap
    refreshVideoPreferences()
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
        "play" -> {
          val pausedForMs =
            if (userPausedAtMs > 0L) System.currentTimeMillis() - userPausedAtMs else 0L
          userPaused = false
          userPausedAtMs = 0L
          if (isLiveMode && pausedForMs > 30_000L && !exo.isCurrentWindowSeekable) {
            // Raw TS cannot timeshift: after a long pause the socket is stale
            // and resuming just stalls until failover skips the channel.
            // Rejoin at the live edge with a fresh connection instead.
            loadCurrentMedia()
            return@post
          }
          if (exo.playbackState == Player.STATE_IDLE || exo.playbackState == Player.STATE_ENDED) {
            exo.prepare()
          }
          exo.playWhenReady = true
          exo.play()
        }
        "pause" -> {
          userPaused = true
          userPausedAtMs = System.currentTimeMillis()
          exo.playWhenReady = false
          exo.pause()
        }
        "resumeFromPip" -> {
          try {
            playerView.onResume()
            playerView.player = null
            playerView.player = exo
            if (aspectMode != "fit") {
              applyCutoutFullscreen(true)
            }
            measureAndLayout.run()
            if (!userPaused) {
              if (exo.playbackState == Player.STATE_IDLE || exo.playbackState == Player.STATE_ENDED) {
                exo.prepare()
              }
              exo.playWhenReady = true
              exo.play()
            }
          } catch (_: Throwable) {
          }
        }
        "seek" -> {
          val ms = parts.getOrNull(1)?.toLongOrNull() ?: return@post
          exo.seekTo(ms.coerceAtLeast(0L))
        }
        "seekBy" -> {
          val delta = parts.getOrNull(1)?.toLongOrNull() ?: return@post
          if (!exo.isCurrentWindowSeekable) {
            // Progressive MPEG-TS: no seekable window, seekTo would be
            // dropped/reset. Tell JS so it can say so instead of faking it.
            emitEvent(JSONObject().put("type", "timeshiftUnavailable"))
            return@post
          }
          var nextPos = (exo.currentPosition + delta).coerceAtLeast(0L)
          val dur = exo.duration
          if (dur != C.TIME_UNSET && dur > 0L) {
            // Stay inside the DVR window (leave a small live-edge margin).
            nextPos = nextPos.coerceAtMost((dur - 500L).coerceAtLeast(0L))
          }
          exo.seekTo(nextPos)
        }
        "liveEdge" -> {
          userPaused = false
          userPausedAtMs = 0L
          if (exo.isCurrentWindowSeekable) {
            exo.seekToDefaultPosition()
            exo.playWhenReady = true
            exo.play()
          } else {
            // Unseekable TS: only a fresh load rejoins the live edge.
            loadCurrentMedia()
          }
        }
        "videoEnabled" -> {
          val enableVid = parts.getOrNull(1) != "false"
          exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, !enableVid)
            .build()
        }
        "speed" -> {
          val spd = parts.getOrNull(1)?.toFloatOrNull()?.coerceIn(0.5f, 2.5f) ?: 1.0f
          lastSyncRate = spd
          exo.playbackParameters = PlaybackParameters(spd, 1.0f)
        }
        "syncTo" -> {
          val targetMs = parts.getOrNull(1)?.toLongOrNull() ?: return@post
          val wantPlay = parts.getOrNull(2) != "false"
          val forceSeek = parts.getOrNull(3) == "force"
          userPaused = !wantPlay
          if (!wantPlay) {
            if (exo.isPlaying) {
              exo.playWhenReady = false
              exo.pause()
            }
            if (kotlin.math.abs(lastSyncRate - 1.0f) > 0.005f) {
              lastSyncRate = 1.0f
              exo.playbackParameters = PlaybackParameters(1.0f, 1.0f)
            }
            return@post
          }
          if (exo.playbackState == Player.STATE_IDLE || exo.playbackState == Player.STATE_ENDED) {
            exo.prepare()
          }
          if (!exo.playWhenReady) {
            exo.playWhenReady = true
            exo.play()
          }
          if (exo.playbackState == Player.STATE_BUFFERING && !forceSeek) return@post
          val dur = if (exo.duration == C.TIME_UNSET) 0L else exo.duration
          val clamped = if (dur > 1000L) targetMs.coerceIn(0L, dur - 350L) else targetMs.coerceAtLeast(0L)
          val cur = exo.currentPosition.coerceAtLeast(0L)
          val diff = clamped - cur
          val absDiff = kotlin.math.abs(diff)
          lastSyncDriftMs = diff
          val now = System.currentTimeMillis()
          if (forceSeek || (absDiff > 2000L && (now - lastSyncHardSeekAt) > 6000L)) {
            if (kotlin.math.abs(lastSyncRate - 1.0f) > 0.005f) {
              lastSyncRate = 1.0f
              exo.playbackParameters = PlaybackParameters(1.0f, 1.0f)
            }
            lastSyncHardSeekAt = now
            exo.seekTo((clamped + 40L).coerceAtLeast(0L))
          } else if (absDiff > 60L) {
            // Gentle, pitch-preserved speed trims: the old coarse steps warped
            // the audio and kept the picture engine re-seeking.
            val step = when {
              absDiff > 600L -> 0.06f
              absDiff > 250L -> 0.035f
              else -> 0.02f
            }
            val nextRate = if (diff > 0L) (1.0f + step) else (1.0f - step)
            if (kotlin.math.abs(lastSyncRate - nextRate) > 0.008f) {
              lastSyncRate = nextRate
              exo.playbackParameters = PlaybackParameters(nextRate, 1.0f)
            }
          } else if (kotlin.math.abs(lastSyncRate - 1.0f) > 0.005f) {
            lastSyncRate = 1.0f
            exo.playbackParameters = PlaybackParameters(1.0f, 1.0f)
          }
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

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    post {
      measureAndLayout.run()
      val exo = player
      if (exo != null && w > 0 && h > 0 && (w != oldw || h != oldh)) {
        try {
          playerView.onResume()
          if (!userPaused) {
            if (exo.playbackState == Player.STATE_IDLE || exo.playbackState == Player.STATE_ENDED) {
              exo.prepare()
            }
            if (!exo.isPlaying && exo.playbackState != Player.STATE_BUFFERING) {
              exo.playWhenReady = true
              exo.play()
            }
          }
        } catch (_: Throwable) {
        }
      }
    }
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == VISIBLE) {
      post {
        val exo = player
        if (exo == null && !currentUrl.isNullOrBlank()) {
          loadCurrentMedia()
        } else if (exo != null) {
          try {
            playerView.onResume()
            playerView.player = null
            playerView.player = exo
            if (!userPaused) {
              if (exo.playbackState == Player.STATE_IDLE || exo.playbackState == Player.STATE_ENDED) {
                exo.prepare()
              }
              exo.playWhenReady = true
              exo.play()
            }
          } catch (_: Throwable) {
          }
        }
      }
    }
  }

  private val tvKeyListener = object : BhavinTvRemoteHelper.PlayerKeyListener {
    override fun onTvKey(action: String): Boolean {
      if (isLiteMode || isUltraLiteMode) return false
      post {
        onPlayerEvent(
          mapOf(
            "data" to JSONObject()
              .put("type", "tv_key")
              .put("key", action)
              .toString()
          )
        )
      }
      return true
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (!isLiteMode && !isUltraLiteMode) {
      BhavinTvRemoteHelper.activePlayerListener = tvKeyListener
    }
    try {
      if (BhavinTvRemoteHelper.isTelevision(context)) requestFocus()
    } catch (_: Throwable) {
    }
    if (aspectMode != "fit") {
      applyCutoutFullscreen(true)
    }
    post {
      val exo = player
      if (exo == null && !currentUrl.isNullOrBlank()) {
        loadCurrentMedia()
      } else if (exo != null) {
        playerView.onResume()
        playerView.player = exo
        if (!userPaused) {
          exo.playWhenReady = true
          exo.play()
        }
      }
    }
  }

  private fun releasePlayerOnly() {
    mainHandler.removeCallbacks(pendingLoadRunnable)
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
    if (BhavinTvRemoteHelper.activePlayerListener === tvKeyListener) {
      BhavinTvRemoteHelper.activePlayerListener = null
    }
    releasePlayerOnly()
  }
}

@UnstableApi
class BhavinPlayerModule : Module() {
  private val recActive = AtomicBoolean(false)
  private val recBytes = AtomicLong(0L)
  private var recStartMs: Long = 0L
  private var recPath: String = ""
  private var recThread: Thread? = null
  private val voiceReqCode = 28071
  private var pendingVoicePromise: Promise? = null

  private fun stopPvrInternal(): Map<String, Any> {
    recActive.set(false)
    try {
      recThread?.join(1200)
    } catch (_: Throwable) {
    }
    recThread = null
    val durSec = if (recStartMs > 0L) ((System.currentTimeMillis() - recStartMs) / 1000L) else 0L
    val bytes = recBytes.get()
    val path = recPath
    recStartMs = 0L
    return mapOf(
      "active" to false,
      "bytes" to bytes.toDouble(),
      "durationSec" to durSec.toInt(),
      "path" to path
    )
  }

  private fun videoCodecCapabilitiesJson(): String {
    val mimes = linkedMapOf(
      "avc" to "video/avc",
      "hevc" to "video/hevc",
      "vp9" to "video/x-vnd.on2.vp9",
      "av1" to "video/av01"
    )
    val heights = intArrayOf(2160, 1440, 1080, 720, 480)
    val root = JSONObject()
    try {
      val codecs = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
      for ((family, mime) in mimes) {
        var bestHardware: JSONObject? = null
        var bestSoftware: JSONObject? = null
        for (info in codecs) {
          if (info.isEncoder) continue
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && info.isAlias) continue
          val capsInfo = try {
            info.getCapabilitiesForType(mime).videoCapabilities
          } catch (_: Throwable) {
            null
          }
          if (capsInfo == null) continue
          val videoCaps = capsInfo
          val isHardware = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            info.isHardwareAccelerated
          } else {
            !info.name.startsWith("OMX.google.") && !info.name.startsWith("c2.android.")
          }
          var max30 = 0
          var max60 = 0
          for (h in heights) {
            var w = (h * 16) / 9
            if ((w and 1) == 1) w += 1
            val ok30 = try {
              videoCaps.areSizeAndRateSupported(w, h, 30.0)
            } catch (_: Throwable) {
              false
            }
            if (ok30 && max30 == 0) max30 = h
            val ok60 = try {
              videoCaps.areSizeAndRateSupported(w, h, 60.0)
            } catch (_: Throwable) {
              false
            }
            if (ok60 && max60 == 0) max60 = h
            if (max30 == heights[0] && max60 == heights[0]) break
          }
          if (max30 <= 0) continue
          val entry = JSONObject()
            .put("hardware", isHardware)
            .put("maxHeight", max30)
            .put("maxHeight60", max60)
          if (isHardware) {
            if (bestHardware == null || max30 > (bestHardware?.optInt("maxHeight") ?: 0)) {
              bestHardware = entry
            }
          } else if (bestSoftware == null || max30 > (bestSoftware?.optInt("maxHeight") ?: 0)) {
            bestSoftware = entry
          }
        }
        val chosen = bestHardware ?: if (family == "av1") bestSoftware else null
        if (chosen != null) {
          root.put(family, chosen)
        } else if (family in BUNDLED_SOFTWARE_CODECS) {
          root.put(
            family,
            JSONObject()
              .put("hardware", false)
              .put("maxHeight", 1080)
              .put("maxHeight60", 720)
              .put("bundled", true)
          )
        }
      }
    } catch (_: Throwable) {
    }
    return root.toString()
  }

  override fun definition() = ModuleDefinition {
    Name("BhavinPlayer")

    Function("getVideoCapabilities") {
      videoCodecCapabilitiesJson()
    }

    Function("enterPipMode") { aspectW: Int, aspectH: Int ->
      val act = appContext.currentActivity ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      try {
        val w = aspectW.coerceIn(1, 32)
        val h = aspectH.coerceIn(1, 32)
        val params = PictureInPictureParams.Builder()
          .setAspectRatio(Rational(w, h))
          .build()
        act.runOnUiThread {
          try {
            act.enterPictureInPictureMode(params)
          } catch (_: Throwable) {
          }
        }
        true
      } catch (_: Throwable) {
        false
      }
    }

    Function("startRecording") { url: String, headersJson: String?, fileName: String ->
      if (url.isBlank()) return@Function false
      stopPvrInternal()
      val ctx = appContext.reactContext ?: return@Function false
      val baseDir = ctx.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: ctx.filesDir
      val pvrDir = File(baseDir, "BhavinPVR")
      pvrDir.mkdirs()
      val safe = fileName.replace(Regex("[^a-zA-Z0-9._-]+"), "_").take(48).ifBlank { "live" }
      val outFile = File(pvrDir, "${safe}_${System.currentTimeMillis()}.ts")
      recPath = outFile.absolutePath
      recBytes.set(0L)
      recStartMs = System.currentTimeMillis()
      recActive.set(true)

      val t = Thread {
        try {
          val client = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .followRedirects(true)
            .build()
          val reqBuilder = Request.Builder().url(url)
          if (!headersJson.isNullOrBlank()) {
            try {
              val obj = JSONObject(headersJson)
              val ks = obj.keys()
              while (ks.hasNext()) {
                val k = ks.next()
                val v = obj.optString(k, "")
                if (k.isNotBlank() && v.isNotBlank()) reqBuilder.header(k, v)
              }
            } catch (_: Throwable) {
            }
          }
          client.newCall(reqBuilder.build()).execute().use { resp ->
            val stream = resp.body?.byteStream() ?: return@use
            FileOutputStream(outFile).use { fos ->
              val buf = ByteArray(16384)
              while (recActive.get()) {
                val n = stream.read(buf)
                if (n <= 0) break
                fos.write(buf, 0, n)
                recBytes.addAndGet(n.toLong())
              }
              fos.flush()
            }
          }
        } catch (_: Throwable) {
        } finally {
          recActive.set(false)
        }
      }
      t.isDaemon = true
      t.start()
      recThread = t
      true
    }

    Function("stopRecording") {
      stopPvrInternal()
    }

    Function("getRecordingStatus") {
      val durSec = if (recActive.get() && recStartMs > 0L) {
        ((System.currentTimeMillis() - recStartMs) / 1000L).toInt()
      } else {
        0
      }
      mapOf(
        "active" to recActive.get(),
        "bytes" to recBytes.get().toDouble(),
        "durationSec" to durSec,
        "path" to recPath
      )
    }

    Function("listRecordings") {
      val ctx = appContext.reactContext ?: return@Function "[]"
      val baseDir = ctx.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: ctx.filesDir
      val pvrDir = File(baseDir, "BhavinPVR")
      val files = pvrDir.listFiles()?.filter { it.isFile && it.length() > 1024L }
        ?.sortedByDescending { it.lastModified() }
        ?: emptyList()
      val arr = JSONArray()
      for (f in files) {
        arr.put(
          JSONObject()
            .put("name", f.name)
            .put("path", f.absolutePath)
            .put("uri", Uri.fromFile(f).toString())
            .put("bytes", f.length())
            .put("modifiedMs", f.lastModified())
        )
      }
      arr.toString()
    }

    Function("deleteRecording") { path: String ->
      try {
        val f = File(path)
        if (f.exists() && f.absolutePath.contains("BhavinPVR")) f.delete() else false
      } catch (_: Throwable) {
        false
      }
    }

    OnDestroy {
      stopPvrInternal()
      pendingVoicePromise?.resolve("")
      pendingVoicePromise = null
    }

    AsyncFunction("startVoiceSearchAsync") { prompt: String?, promise: Promise ->
      val act = appContext.currentActivity
      if (act == null) {
        promise.resolve("")
        return@AsyncFunction
      }
      pendingVoicePromise?.resolve("")
      pendingVoicePromise = promise
      try {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
          )
          putExtra(
            RecognizerIntent.EXTRA_PROMPT,
            prompt ?: "Speak song, artist, podcast, audiobook, TV or movie..."
          )
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        act.startActivityForResult(intent, voiceReqCode)
      } catch (_: Throwable) {
        pendingVoicePromise = null
        promise.resolve("")
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == voiceReqCode) {
        val p = pendingVoicePromise
        pendingVoicePromise = null
        if (payload.resultCode == Activity.RESULT_OK) {
          val matches = payload.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
          p?.resolve(matches?.firstOrNull()?.trim() ?: "")
        } else {
          p?.resolve("")
        }
      }
    }

    View(BhavinNativeMediaPlayerView::class) {
      Events("onPlayerEvent")

      Prop("url") { view: BhavinNativeMediaPlayerView, url: String? ->
        view.setSourceUrl(url)
      }

      Prop("audioTrackUrl") { view: BhavinNativeMediaPlayerView, url: String? ->
        view.setAudioTrackUrl(url)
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

      Prop("ultraLite") { view: BhavinNativeMediaPlayerView, ultra: Boolean ->
        view.setUltraLite(ultra)
      }

      Prop("afrEnabled") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setAfrEnabled(enabled)
      }

      Prop("subtitleSize") { view: BhavinNativeMediaPlayerView, size: String? ->
        view.setSubtitleSize(size)
      }

      Prop("subtitleColor") { view: BhavinNativeMediaPlayerView, color: String? ->
        view.setSubtitleColor(color)
      }

      Prop("subtitleBgOpacity") { view: BhavinNativeMediaPlayerView, opacity: Int ->
        view.setSubtitleBgOpacity(opacity)
      }

      Prop("muted") { view: BhavinNativeMediaPlayerView, muted: Boolean ->
        view.setMuted(muted)
      }

      Prop("manageAudioFocus") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setManageAudioFocus(enabled)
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

      Prop("preferHindiAudio") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setPreferHindiAudio(enabled)
      }

      Prop("preferredAudioLangs") { view: BhavinNativeMediaPlayerView, langs: String? ->
        view.setPreferredAudioLangs(langs)
      }

      Prop("pinchZoomEnabled") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setPinchZoom(enabled)
      }

      Prop("preferHardwareVideo") { view: BhavinNativeMediaPlayerView, enabled: Boolean ->
        view.setPreferHardwareVideo(enabled)
      }

      Prop("videoHeightCap") { view: BhavinNativeMediaPlayerView, height: Double ->
        view.setVideoHeightCap(height)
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
