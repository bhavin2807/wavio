package expo.modules.bhavinwebview

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject

@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class BhavinNativeWebView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onMessage by EventDispatcher()

  private var currentUrl: String? = null
  private var currentHtml: String? = null
  private var lastJsCommand: String? = null
  private var lastNavAction: String? = null
  var baseUrl: String = "https://ma.bhavin.lat/"
  var pinchZoomEnabled: Boolean = false
  var defaultStretch: Boolean = false

  private var zoomScale = 1.0f
  private var transX = 0f
  private var transY = 0f

  private fun computeStretchScale(): Float {
    val w = width.toFloat()
    val h = height.toFloat()
    if (w <= 0f || h <= 0f) return 1.28f
    val viewAspect = w / h
    val videoAspect = 16f / 9f
    return if (viewAspect > videoAspect) {
      (viewAspect / videoAspect).coerceIn(1.05f, 1.85f)
    } else {
      (videoAspect / viewAspect).coerceIn(1.05f, 1.85f)
    }
  }

  fun applyModalCutoutAndImmersive(enabled: Boolean) {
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

  fun setStretchMode(enabled: Boolean) {
    defaultStretch = enabled
    zoomScale = if (enabled) computeStretchScale() else 1.0f
    transX = 0f
    transY = 0f
    applyZoom()
    if (pinchZoomEnabled) {
      applyModalCutoutAndImmersive(enabled)
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    try {
      webView.onResume()
      webView.resumeTimers()
    } catch (_: Throwable) {
    }
    if (pinchZoomEnabled && defaultStretch) {
      applyModalCutoutAndImmersive(true)
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    try {
      webView.onResume()
      webView.resumeTimers()
    } catch (_: Throwable) {
    }
    if (defaultStretch && w > 0 && h > 0) {
      post {
        zoomScale = computeStretchScale()
        transX = 0f
        transY = 0f
        applyZoom()
      }
    }
  }

  private val scaleDetector = ScaleGestureDetector(
    context,
    object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(detector: ScaleGestureDetector): Boolean {
        if (!pinchZoomEnabled) return false
        val next = (zoomScale * detector.scaleFactor).coerceIn(1.0f, 3.0f)
        zoomScale = next
        applyZoom()
        return true
      }
    }
  )

  private val tapDetector = GestureDetector(
    context,
    object : GestureDetector.SimpleOnGestureListener() {
      override fun onDoubleTap(e: MotionEvent): Boolean {
        if (!pinchZoomEnabled) return false
        val stretched = computeStretchScale()
        zoomScale = if (zoomScale > 1.08f) 1.0f else stretched
        transX = 0f
        transY = 0f
        applyZoom()
        return true
      }
    }
  )

  private val webView: WebView = WebView(context).apply {
    layoutParams = ViewGroup.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )
    setBackgroundColor(Color.BLACK)
    isHorizontalScrollBarEnabled = false
    isVerticalScrollBarEnabled = false
    settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      databaseEnabled = true
      mediaPlaybackRequiresUserGesture = false
      mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
      loadWithOverviewMode = true
      useWideViewPort = true
      builtInZoomControls = false
      displayZoomControls = false
      userAgentString =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
    }
    CookieManager.getInstance().setAcceptCookie(true)
    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
    setDownloadListener { downloadUrl, _, _, _, _ ->
      try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl)).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      } catch (_: Throwable) {
      }
    }
    webChromeClient = object : WebChromeClient() {
      override fun onPermissionRequest(request: PermissionRequest?) {
        request?.grant(request.resources)
      }

      override fun getDefaultVideoPoster(): Bitmap {
        return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).apply {
          eraseColor(Color.BLACK)
        }
      }
    }
    webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
        val u = request?.url?.toString() ?: return false
        if (u.startsWith("http://") || u.startsWith("https://")) return false
        try {
          val intent = Intent(Intent.ACTION_VIEW, Uri.parse(u)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(intent)
          return true
        } catch (_: Throwable) {
          return false
        }
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        val payload = JSONObject().apply {
          put("type", "nav")
          put("url", url ?: "")
          put("title", view?.title ?: "")
          put("canGoBack", view?.canGoBack() ?: false)
          put("canGoForward", view?.canGoForward() ?: false)
        }.toString()
        post { onMessage(mapOf("data" to payload)) }
      }
    }
    val jsBridge = object {
      @JavascriptInterface
      fun postMessage(payload: String) {
        post {
          onMessage(mapOf("data" to payload))
        }
      }
    }
    addJavascriptInterface(jsBridge, "BhavinBridge")
    addJavascriptInterface(jsBridge, "ReactNativeWebView")
  }

  init {
    setBackgroundColor(Color.BLACK)
    clipChildren = true
    addView(webView)
  }

  private fun applyZoom() {
    webView.scaleX = zoomScale
    webView.scaleY = zoomScale
    webView.translationX = if (zoomScale <= 1.01f) 0f else transX
    webView.translationY = if (zoomScale <= 1.01f) 0f else transY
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

  fun loadUrlSafe(url: String?) {
    if (url.isNullOrBlank() || url == currentUrl) return
    currentUrl = url
    currentHtml = null
    webView.loadUrl(url)
  }

  fun loadHtmlSafe(html: String?) {
    if (html.isNullOrBlank() || html == currentHtml) return
    currentHtml = html
    currentUrl = null
    zoomScale = if (defaultStretch) computeStretchScale() else 1.0f
    transX = 0f
    transY = 0f
    applyZoom()
    webView.loadDataWithBaseURL(baseUrl, html, "text/html", "UTF-8", null)
  }

  fun runJsCommand(cmd: String?) {
    if (cmd.isNullOrBlank() || cmd == lastJsCommand) return
    lastJsCommand = cmd
    val idx = cmd.indexOf(':')
    val code = if (idx > 0) cmd.substring(idx + 1) else cmd
    if (code.isNotBlank()) {
      webView.post {
        webView.evaluateJavascript(code, null)
      }
    }
  }

  fun runNavAction(action: String?) {
    if (action.isNullOrBlank() || action == lastNavAction) return
    lastNavAction = action
    val idx = action.indexOf(':')
    val verb = if (idx > 0) action.substring(idx + 1) else action
    webView.post {
      when (verb) {
        "back" -> if (webView.canGoBack()) webView.goBack()
        "forward" -> if (webView.canGoForward()) webView.goForward()
        "reload" -> webView.reload()
      }
    }
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    // Do NOT pause/stop WebView on transient detach during portrait<->landscape
    // window cutout relayouts — React explicitly runs __bhavinStop() when closing the modal.
  }
}

class BhavinWebViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BhavinWebView")

    Function("setImmersiveFullscreen") { enabled: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        val win = activity.window ?: return@runOnUiThread
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val lp = win.attributes
          lp.layoutInDisplayCutoutMode = if (enabled) {
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
          } else {
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
          }
          win.attributes = lp
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          val lp = win.attributes
          lp.layoutInDisplayCutoutMode = if (enabled) {
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
          } else {
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
          }
          win.attributes = lp
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val controller = win.insetsController ?: return@runOnUiThread
          if (enabled) {
            controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
            controller.systemBarsBehavior =
              WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
          } else {
            controller.show(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
          }
        } else {
          @Suppress("DEPRECATION")
          win.decorView.systemUiVisibility = if (enabled) {
            (View.SYSTEM_UI_FLAG_FULLSCREEN
              or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
              or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
              or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
              or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
          } else {
            View.SYSTEM_UI_FLAG_VISIBLE
          }
        }
      }
    }

    View(BhavinNativeWebView::class) {
      Events("onMessage")

      Prop("url") { view: BhavinNativeWebView, url: String? ->
        view.loadUrlSafe(url)
      }

      Prop("html") { view: BhavinNativeWebView, html: String? ->
        view.loadHtmlSafe(html)
      }

      Prop("baseUrl") { view: BhavinNativeWebView, baseUrl: String? ->
        view.baseUrl = baseUrl ?: "https://ma.bhavin.lat/"
      }

      Prop("jsCommand") { view: BhavinNativeWebView, cmd: String? ->
        view.runJsCommand(cmd)
      }

      Prop("navAction") { view: BhavinNativeWebView, action: String? ->
        view.runNavAction(action)
      }

      Prop("pinchZoomEnabled") { view: BhavinNativeWebView, enabled: Boolean ->
        view.pinchZoomEnabled = enabled
      }

      Prop("defaultStretch") { view: BhavinNativeWebView, enabled: Boolean ->
        view.setStretchMode(enabled)
      }
    }
  }
}
