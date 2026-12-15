package expo.modules.bhavinwebview

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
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

@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class BhavinNativeWebView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onMessage by EventDispatcher()

  private var currentUrl: String? = null
  private var currentHtml: String? = null
  private var lastJsCommand: String? = null
  var baseUrl: String = "https://ma.bhavin.lat/"
  var pinchZoomEnabled: Boolean = false

  private var zoomScale = 1.0f
  private var transX = 0f
  private var transY = 0f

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
        zoomScale = if (zoomScale > 1.15f) 1.0f else 1.38f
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
    webChromeClient = WebChromeClient()
    webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
        return false
      }
    }
    addJavascriptInterface(
      object {
        @JavascriptInterface
        fun postMessage(payload: String) {
          post {
            onMessage(mapOf("data" to payload))
          }
        }
      },
      "BhavinBridge"
    )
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
    zoomScale = 1.0f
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

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    try {
      webView.evaluateJavascript("try{if(window.__bhavinStop)window.__bhavinStop();}catch(e){}", null)
      webView.onPause()
    } catch (_: Throwable) {
    }
  }
}

class BhavinWebViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BhavinWebView")

    Function("setImmersiveFullscreen") { enabled: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        val win = activity.window ?: return@runOnUiThread
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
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

      Prop("pinchZoomEnabled") { view: BhavinNativeWebView, enabled: Boolean ->
        view.pinchZoomEnabled = enabled
      }
    }
  }
}
