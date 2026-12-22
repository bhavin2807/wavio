package expo.modules.bhavinplayer

import android.app.Activity
import android.app.UiModeManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import java.lang.ref.WeakReference
import kotlin.math.abs
import kotlin.math.hypot

/**
 * Native Android TV / Firestick 4K Max / Chromecast with Google TV 4K Remote Engine.
 *
 * Solves standard React Native + GestureHandler TV D-Pad issues across EVERY screen & Modal:
 * 1. Walks the topmost active window (MainActivity OR React Native <Modal> Dialog) to find all
 *    visible interactive views (Pressable, GestureHandler buttons, BottomTabBar, EditText, etc.).
 * 2. Renders a crisp glowing emerald (#10b981) focus ring overlay tracking the focused view.
 * 3. Smooth 2D spatial D-Pad traversal with automatic ScrollView / HorizontalScrollView /
 *    RecyclerView scrolling so lists & carousels never trap focus.
 * 4. Synthesizes genuine native ACTION_DOWN + ACTION_UP touch events at the focused view center
 *    on DPAD_CENTER / ENTER so GestureHandler & Pressable buttons always trigger reliably.
 * 5. Bridges hardware TV media/channel keys (CH+, CH-, Play/Pause, FF, REW) directly to the
 *    active BhavinPlayerView when fullscreen video is playing.
 * 6. Menu / Info key toggles optional smooth TV Pointer Cursor mode for dragging scrub bars or
 *    interacting with WebViews.
 */
object BhavinTvRemoteHelper {

  interface PlayerKeyListener {
    fun onTvKey(action: String): Boolean
  }

  @Volatile
  var activePlayerListener: PlayerKeyListener? = null

  private val mainHandler = Handler(Looper.getMainLooper())
  private var tvActive = false
  private var cursorMode = false
  private var cursorX = 480f
  private var cursorY = 300f
  private var focusedRef: WeakReference<View>? = null
  private var overlayRef: WeakReference<TvFocusOverlayView>? = null
  private var hookedModalWindows = mutableSetOf<Int>()
  // Root override for keys delivered to a view inside a React Native Modal
  // Dialog (player): use that Dialog's own root instead of mViews reflection.
  private var forcedRootRef: WeakReference<ViewGroup>? = null
  // Last Dialog root that delivered keys to the player, kept for delayed
  // overlay updates (posted runnables run after forcedRootRef is restored).
  private var dialogRootRef: WeakReference<ViewGroup>? = null
  private var hookedWindowRef: WeakReference<Window>? = null

  fun isTelevision(ctx: Context): Boolean {
    return try {
      val ui = ctx.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
      if (ui?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) return true
      val pm = ctx.packageManager
      pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
        !pm.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)
    } catch (_: Throwable) {
      false
    }
  }

  fun attachIfTv(activity: Activity) {
    if (isTelevision(activity)) {
      tvActive = true
      hookActivityWindow(activity)
      mainHandler.postDelayed({
        hookActivityWindow(activity)
        ensureOverlay(activity)
        ensureInitialFocus(activity)
      }, 450L)
    }
  }

  /**
   * Wrap the Activity window callback so D-Pad keys reach the TV engine first.
   * Works even where WindowManagerGlobal.mViews reflection is blocked on newer
   * Google TV / Chromecast builds, so the remote keeps working.
   */
  private fun hookActivityWindow(activity: Activity) {
    try {
      val win = activity.window ?: return
      if (hookedWindowRef?.get() === win) return
      val orig = win.callback ?: return
      win.callback = object : Window.Callback by orig {
        override fun dispatchKeyEvent(event: KeyEvent): Boolean {
          if (handleKeyEvent(activity, event)) return true
          return orig.dispatchKeyEvent(event)
        }
      }
      hookedWindowRef = WeakReference(win)
    } catch (_: Throwable) {
    }
  }

  /**
   * Key entry for views inside a React Native <Modal> Dialog (fullscreen
   * player). Uses that Dialog's own root view for the focus ring and taps.
   */
  fun handleViewKeyEvent(view: View, event: KeyEvent): Boolean {
    val activity = view.context as? Activity ?: return false
    val root = view.rootView as? ViewGroup ?: return false
    val prev = forcedRootRef
    dialogRootRef = WeakReference(root)
    forcedRootRef = WeakReference(root)
    try {
      return handleKeyEvent(activity, event)
    } finally {
      forcedRootRef = prev
    }
  }

  /**
   * Hook active React Native <Modal> Dialog windows so D-Pad keys work inside Modals too!
   */
  private fun hookTopDialogWindowIfNeeded(activity: Activity) {
    try {
      val topRoot = findTopWindowRoot(activity) ?: return
      if (topRoot === activity.window.decorView) return
      val id = System.identityHashCode(topRoot)
      if (hookedModalWindows.contains(id)) return

      // Try to intercept via Dialog Window.Callback if exposed on DecorView
      val wField = try {
        topRoot.javaClass.getDeclaredField("mWindow").apply { isAccessible = true }
      } catch (_: Throwable) {
        null
      }
      val win = wField?.get(topRoot) as? Window ?: return
      val origCb = win.callback ?: return
      hookedModalWindows.add(id)
      win.callback = object : Window.Callback by origCb {
        override fun dispatchKeyEvent(event: KeyEvent): Boolean {
          if (handleKeyEvent(activity, event)) return true
          return origCb.dispatchKeyEvent(event)
        }
      }
    } catch (_: Throwable) {
      // Safe fallback: MainActivity dispatchKeyEvent still handles non-modal screens
    }
  }

  fun handleKeyEvent(activity: Activity, event: KeyEvent): Boolean {
    val code = event.keyCode
    val isDpad = code == KeyEvent.KEYCODE_DPAD_UP ||
      code == KeyEvent.KEYCODE_DPAD_DOWN ||
      code == KeyEvent.KEYCODE_DPAD_LEFT ||
      code == KeyEvent.KEYCODE_DPAD_RIGHT ||
      code == KeyEvent.KEYCODE_DPAD_CENTER ||
      code == KeyEvent.KEYCODE_ENTER ||
      code == KeyEvent.KEYCODE_NUMPAD_ENTER ||
      code == KeyEvent.KEYCODE_BUTTON_A

    val isMediaOrChannel = code == KeyEvent.KEYCODE_CHANNEL_UP ||
      code == KeyEvent.KEYCODE_CHANNEL_DOWN ||
      code == KeyEvent.KEYCODE_PAGE_UP ||
      code == KeyEvent.KEYCODE_PAGE_DOWN ||
      code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE ||
      code == KeyEvent.KEYCODE_MEDIA_PLAY ||
      code == KeyEvent.KEYCODE_MEDIA_PAUSE ||
      code == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD ||
      code == KeyEvent.KEYCODE_MEDIA_REWIND ||
      code == KeyEvent.KEYCODE_MEDIA_NEXT ||
      code == KeyEvent.KEYCODE_MEDIA_PREVIOUS ||
      code == KeyEvent.KEYCODE_MENU ||
      code == KeyEvent.KEYCODE_INFO ||
      code == KeyEvent.KEYCODE_GUIDE

    if (!isDpad && !isMediaOrChannel) {
      if (code == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_DOWN) {
        if (cursorMode) {
          cursorMode = false
          updateOverlay(activity)
          return true
        }
        if (tvActive) {
          // Restore emerald focus ring after Modal / Screen transition completes on BACK
          mainHandler.postDelayed({
            hookTopDialogWindowIfNeeded(activity)
            ensureInitialFocus(activity)
            updateOverlay(activity)
          }, 300L)
        }
      }
      return false
    }

    // Activate TV engine automatically when a D-Pad / TV remote key arrives
    if (!tvActive) {
      tvActive = true
    }

    // Consume ACTION_UP cleanly for keys we handle on ACTION_DOWN (prevent double-clicks)
    if (event.action != KeyEvent.ACTION_DOWN) {
      return isDpad || isMediaOrChannel
    }

    hookTopDialogWindowIfNeeded(activity)

    // 1. Hardware Media & Channel keys go directly to active fullscreen player first!
    val playerListener = activePlayerListener
    if (playerListener != null) {
      val mapped = when (code) {
        KeyEvent.KEYCODE_CHANNEL_UP, KeyEvent.KEYCODE_PAGE_UP -> "channel_up"
        KeyEvent.KEYCODE_CHANNEL_DOWN, KeyEvent.KEYCODE_PAGE_DOWN -> "channel_down"
        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_PLAY, KeyEvent.KEYCODE_MEDIA_PAUSE -> "play_pause"
        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> "ff"
        KeyEvent.KEYCODE_MEDIA_REWIND -> "rew"
        KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
        KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "prev"
        KeyEvent.KEYCODE_MENU, KeyEvent.KEYCODE_INFO, KeyEvent.KEYCODE_GUIDE -> "menu"
        else -> null
      }
      if (mapped != null && playerListener.onTvKey(mapped)) {
        return true
      }
    }

    // 2. Menu / Info toggles optional TV Pointer Cursor Mode (outside player or when player didn't consume)
    if (code == KeyEvent.KEYCODE_MENU || code == KeyEvent.KEYCODE_INFO || code == KeyEvent.KEYCODE_GUIDE) {
      cursorMode = !cursorMode
      val root = findTopWindowRoot(activity)
      if (root != null && cursorMode) {
        cursorX = root.width * 0.5f
        cursorY = root.height * 0.5f
      }
      updateOverlay(activity)
      return true
    }

    // 3. Optional TV Pointer Cursor Mode (smooth pixel pointer for sliders/WebViews)
    if (cursorMode) {
      val root = findTopWindowRoot(activity) ?: return false
      val step = if (event.repeatCount > 3) 44f else 24f
      when (code) {
        KeyEvent.KEYCODE_DPAD_UP -> cursorY = (cursorY - step).coerceIn(10f, (root.height - 10).coerceAtLeast(10).toFloat())
        KeyEvent.KEYCODE_DPAD_DOWN -> cursorY = (cursorY + step).coerceIn(10f, (root.height - 10).coerceAtLeast(10).toFloat())
        KeyEvent.KEYCODE_DPAD_LEFT -> cursorX = (cursorX - step).coerceIn(10f, (root.width - 10).coerceAtLeast(10).toFloat())
        KeyEvent.KEYCODE_DPAD_RIGHT -> cursorX = (cursorX + step).coerceIn(10f, (root.width - 10).coerceAtLeast(10).toFloat())
        KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_BUTTON_A -> {
          dispatchSyntheticTap(root, cursorX, cursorY)
          return true
        }
        else -> return false
      }
      updateOverlay(activity)
      return true
    }

    // 4. Smart EditText keyboard handling: prevent TV D-Pad trapping inside search boxes!
    val currentAndroidFocus = activity.currentFocus
    if (currentAndroidFocus is EditText) {
      if (code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_NUMPAD_ENTER) {
        return false
      }
      if (code == KeyEvent.KEYCODE_DPAD_UP || code == KeyEvent.KEYCODE_DPAD_DOWN) {
        // Escape text field vertically to reach search results or tabs above/below
        try {
          val imm = activity.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
          imm?.hideSoftInputFromWindow(currentAndroidFocus.windowToken, 0)
        } catch (_: Throwable) {}
        currentAndroidFocus.clearFocus()
        focusedRef = WeakReference(currentAndroidFocus)
        moveFocus(activity, if (code == KeyEvent.KEYCODE_DPAD_DOWN) View.FOCUS_DOWN else View.FOCUS_UP)
        return true
      }
    }

    // 5. Standard Spatial D-Pad Focus Navigation!
    return when (code) {
      KeyEvent.KEYCODE_DPAD_UP -> { moveFocus(activity, View.FOCUS_UP); true }
      KeyEvent.KEYCODE_DPAD_DOWN -> { moveFocus(activity, View.FOCUS_DOWN); true }
      KeyEvent.KEYCODE_DPAD_LEFT -> { moveFocus(activity, View.FOCUS_LEFT); true }
      KeyEvent.KEYCODE_DPAD_RIGHT -> { moveFocus(activity, View.FOCUS_RIGHT); true }
      KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_BUTTON_A -> {
        pressFocused(activity)
        true
      }
      else -> false
    }
  }

  private fun findTopWindowRoot(activity: Activity): ViewGroup? {
    forcedRootRef?.get()?.let { r ->
      if (r.isAttachedToWindow && r.isShown) return r
    }
    dialogRootRef?.get()?.let { r ->
      val rootView: View = r
      if (r.isAttachedToWindow && r.isShown && rootView !== overlayRef?.get()) return r
    }
    try {
      val wmClass = Class.forName("android.view.WindowManagerGlobal")
      val getInst = wmClass.getMethod("getInstance")
      val inst = getInst.invoke(null)
      val viewsField = wmClass.getDeclaredField("mViews").apply { isAccessible = true }
      @Suppress("UNCHECKED_CAST")
      val views = viewsField.get(inst) as? List<View>
      if (!views.isNullOrEmpty()) {
        for (i in views.size - 1 downTo 0) {
          val v = views[i]
          if (v is ViewGroup && v.isShown && v.width > 100 && v.height > 100 && v !is TvFocusOverlayView) {
            return v
          }
        }
      }
    } catch (_: Throwable) {
      // Fallback below
    }
    return activity.window?.decorView as? ViewGroup
  }

  private fun ensureOverlay(activity: Activity): TvFocusOverlayView? {
    val root = findTopWindowRoot(activity) ?: return null
    val existing = overlayRef?.get()
    if (existing != null && existing.parent === root) {
      existing.bringToFront()
      return existing
    }
    try {
      (existing?.parent as? ViewGroup)?.removeView(existing)
    } catch (_: Throwable) {}
    val ov = TvFocusOverlayView(activity)
    val lp = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    try {
      root.addView(ov, lp)
      ov.elevation = 9999f
      ov.bringToFront()
      overlayRef = WeakReference(ov)
      return ov
    } catch (_: Throwable) {
      return null
    }
  }

  private fun updateOverlay(activity: Activity) {
    val ov = ensureOverlay(activity) ?: return
    val root = findTopWindowRoot(activity) ?: return
    val rootLoc = IntArray(2)
    root.getLocationOnScreen(rootLoc)

    if (cursorMode) {
      ov.setCursor(cursorX, cursorY)
      return
    }
    val f = focusedRef?.get()
    if (f != null && f.isAttachedToWindow && f.isShown && f.width > 0 && f.height > 0) {
      val loc = IntArray(2)
      f.getLocationOnScreen(loc)
      val left = (loc[0] - rootLoc[0]).toFloat()
      val top = (loc[1] - rootLoc[1]).toFloat()
      ov.setFocusRect(RectF(left, top, left + f.width, top + f.height))
    } else {
      ov.clearAll()
    }
  }

  private fun isScrollOrRootContainer(v: View): Boolean {
    if (v is ScrollView || v is HorizontalScrollView) return true
    val name = v.javaClass.name
    return name.contains("ScrollView") ||
      name.contains("RecyclerView") ||
      name.contains("ViewPager") ||
      name.contains("ReactRootView") ||
      name.contains("ReactSurfaceView") ||
      name.contains("ScreenContainer") ||
      name.contains("DecorView") ||
      name.contains("FrameLayout") && v.javaClass.name == "android.widget.FrameLayout"
  }

  private fun isFabricAccessibleClickable(v: View): Boolean {
    if (v.isClickable || v.hasOnClickListeners()) return true
    if (v.isFocusable && !isScrollOrRootContainer(v)) return true
    if (!v.contentDescription.isNullOrBlank() && !isScrollOrRootContainer(v)) return true
    val del = v.accessibilityDelegate
    if (del != null && !isScrollOrRootContainer(v)) {
      try {
        val info = AccessibilityNodeInfo.obtain()
        try {
          del.onInitializeAccessibilityNodeInfo(v, info)
          val cls = info.className?.toString() ?: ""
          if (info.isClickable || info.isCheckable || cls.contains("Button") || cls.contains("Tab") || cls.contains("Switch")) {
            return true
          }
        } finally {
          @Suppress("DEPRECATION")
          info.recycle()
        }
      } catch (_: Throwable) {
      }
    }
    return false
  }

  private fun collectInteractiveViews(root: ViewGroup): List<View> {
    val raw = ArrayList<View>(64)
    val rootW = root.width.coerceAtLeast(1)
    val rootH = root.height.coerceAtLeast(1)
    val maxArea = rootW.toLong() * rootH.toLong() * 52L / 100L
    val rootLoc = IntArray(2)
    root.getLocationOnScreen(rootLoc)

    fun walk(v: View) {
      if (v is TvFocusOverlayView || v.visibility != View.VISIBLE || v.alpha < 0.05f) return
      val w = v.width
      val h = v.height
      if (w <= 12 || h <= 12) {
        if (v is ViewGroup) {
          for (i in 0 until v.childCount) walk(v.getChildAt(i))
        }
        return
      }
      val area = w.toLong() * h.toLong()
      val isInteractive = (v is EditText) ||
        (v.isEnabled && area < maxArea && isFabricAccessibleClickable(v))

      if (isInteractive) {
        val loc = IntArray(2)
        v.getLocationOnScreen(loc)
        val cx = loc[0] - rootLoc[0] + w / 2
        val cy = loc[1] - rootLoc[1] + h / 2
        if (cx in 0..rootW && cy in 0..rootH) {
          raw.add(v)
        }
      }
      if (v is ViewGroup) {
        for (i in 0 until v.childCount) {
          walk(v.getChildAt(i))
        }
      }
    }

    walk(root)

    // Deduplicate overlapping nested wrappers (e.g., Pressable + inner Text/Icon at the same center)
    val result = ArrayList<View>(raw.size)
    for (cand in raw) {
      val cLoc = IntArray(2)
      cand.getLocationOnScreen(cLoc)
      val cCx = cLoc[0] + cand.width / 2
      val cCy = cLoc[1] + cand.height / 2
      val duplicateIdx = result.indexOfFirst { existing ->
        val eLoc = IntArray(2)
        existing.getLocationOnScreen(eLoc)
        val eCx = eLoc[0] + existing.width / 2
        val eCy = eLoc[1] + existing.height / 2
        abs(cCx - eCx) <= 14 && abs(cCy - eCy) <= 14 &&
          abs(cand.width - existing.width) <= 32 && abs(cand.height - existing.height) <= 32
      }
      if (duplicateIdx < 0) {
        result.add(cand)
      }
    }
    return result
  }

  private fun ensureInitialFocus(activity: Activity) {
    val root = findTopWindowRoot(activity) ?: return
    val cur = focusedRef?.get()
    if (cur != null && cur.isAttachedToWindow && cur.isShown && isDescendant(cur, root)) {
      updateOverlay(activity)
      return
    }
    val items = collectInteractiveViews(root)
    if (items.isEmpty()) return
    // Pick top-left-most interactive element (or top tab/search)
    val first = items.minByOrNull { v ->
      val loc = IntArray(2)
      v.getLocationOnScreen(loc)
      loc[1] * 2 + loc[0]
    } ?: items.first()
    focusedRef = WeakReference(first)
    updateOverlay(activity)
  }

  private fun isDescendant(child: View, ancestor: View): Boolean {
    var p = child.parent
    while (p is View) {
      if (p === ancestor) return true
      p = p.parent
    }
    return false
  }

  private fun moveFocus(activity: Activity, direction: Int) {
    val root = findTopWindowRoot(activity) ?: return
    val items = collectInteractiveViews(root)
    if (items.isEmpty()) return

    val cur = focusedRef?.get()
    if (cur == null || !cur.isAttachedToWindow || !cur.isShown || !isDescendant(cur, root)) {
      ensureInitialFocus(activity)
      return
    }

    val curLoc = IntArray(2)
    cur.getLocationOnScreen(curLoc)
    val curCx = curLoc[0] + cur.width / 2f
    val curCy = curLoc[1] + cur.height / 2f

    var best: View? = null
    var bestScore = Float.MAX_VALUE

    for (cand in items) {
      if (cand === cur) continue
      // Skip ancestor/descendant wrappers occupying the exact same center
      val loc = IntArray(2)
      cand.getLocationOnScreen(loc)
      val cx = loc[0] + cand.width / 2f
      val cy = loc[1] + cand.height / 2f
      val dx = cx - curCx
      val dy = cy - curCy

      val valid = when (direction) {
        View.FOCUS_UP -> dy < -10f
        View.FOCUS_DOWN -> dy > 10f
        View.FOCUS_LEFT -> dx < -10f
        View.FOCUS_RIGHT -> dx > 10f
        else -> false
      }
      if (!valid) continue

      val primary = when (direction) {
        View.FOCUS_UP, View.FOCUS_DOWN -> abs(dy)
        else -> abs(dx)
      }
      val secondary = when (direction) {
        View.FOCUS_UP, View.FOCUS_DOWN -> abs(dx)
        else -> abs(dy)
      }

      // Strongly prefer aligned elements in the same column/row, while allowing diagonal fallback
      val score = primary + secondary * 2.4f + hypot(dx, dy) * 0.25f
      if (score < bestScore) {
        bestScore = score
        best = cand
      }
    }

    if (best != null) {
      focusedRef = WeakReference(best)
      scrollIntoView(best)
      updateOverlay(activity)
      mainHandler.postDelayed({ updateOverlay(activity) }, 160L)
    } else {
      // Edge of viewport: smoothly scroll nearest scrollable container in that direction!
      if (scrollAncestor(cur, direction)) {
        mainHandler.postDelayed({
          moveFocusAfterScroll(activity, direction)
        }, 220L)
      }
    }
  }

  private fun moveFocusAfterScroll(activity: Activity, direction: Int) {
    val root = findTopWindowRoot(activity) ?: return
    val items = collectInteractiveViews(root)
    if (items.isEmpty()) return
    val pick = when (direction) {
      View.FOCUS_DOWN -> items.maxByOrNull { v -> IntArray(2).also { v.getLocationOnScreen(it) }[1] }
      View.FOCUS_UP -> items.minByOrNull { v -> IntArray(2).also { v.getLocationOnScreen(it) }[1] }
      View.FOCUS_RIGHT -> items.maxByOrNull { v -> IntArray(2).also { v.getLocationOnScreen(it) }[0] }
      View.FOCUS_LEFT -> items.minByOrNull { v -> IntArray(2).also { v.getLocationOnScreen(it) }[0] }
      else -> null
    }
    if (pick != null) {
      focusedRef = WeakReference(pick)
      updateOverlay(activity)
    }
  }

  private fun scrollIntoView(target: View) {
    try {
      val rect = Rect(0, 0, target.width, target.height)
      target.requestRectangleOnScreen(rect, false)
    } catch (_: Throwable) {}
  }

  private fun scrollAncestor(v: View, direction: Int): Boolean {
    var p = v.parent
    while (p is View) {
      if (direction == View.FOCUS_DOWN || direction == View.FOCUS_UP) {
        val dy = if (direction == View.FOCUS_DOWN) 380 else -380
        if (p.canScrollVertically(if (dy > 0) 1 else -1)) {
          if (p is ScrollView) {
            p.smoothScrollBy(0, dy)
            return true
          }
          try {
            p.javaClass.getMethod("smoothScrollBy", Int::class.javaPrimitiveType, Int::class.javaPrimitiveType).invoke(p, 0, dy)
            return true
          } catch (_: Throwable) {
            try {
              p.scrollBy(0, dy)
              return true
            } catch (_: Throwable) {}
          }
        }
      } else {
        val dx = if (direction == View.FOCUS_RIGHT) 340 else -340
        if (p.canScrollHorizontally(if (dx > 0) 1 else -1)) {
          if (p is HorizontalScrollView) {
            p.smoothScrollBy(dx, 0)
            return true
          }
          try {
            p.javaClass.getMethod("smoothScrollBy", Int::class.javaPrimitiveType, Int::class.javaPrimitiveType).invoke(p, dx, 0)
            return true
          } catch (_: Throwable) {
            try {
              p.scrollBy(dx, 0)
              return true
            } catch (_: Throwable) {}
          }
        }
      }
      p = p.parent
    }
    return false
  }

  private fun pressFocused(activity: Activity) {
    val root = findTopWindowRoot(activity) ?: return
    var target = focusedRef?.get()
    if (target == null || !target.isAttachedToWindow || !target.isShown || !isDescendant(target, root)) {
      ensureInitialFocus(activity)
      target = focusedRef?.get() ?: return
    }

    if (target is EditText) {
      target.isFocusableInTouchMode = true
      target.requestFocus()
      try {
        val imm = activity.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.showSoftInput(target, InputMethodManager.SHOW_IMPLICIT)
      } catch (_: Throwable) {}
      return
    }

    val rootLoc = IntArray(2)
    root.getLocationOnScreen(rootLoc)
    val loc = IntArray(2)
    target.getLocationOnScreen(loc)
    val tapX = (loc[0] - rootLoc[0] + target.width / 2f).coerceIn(2f, (root.width - 2).coerceAtLeast(2).toFloat())
    val tapY = (loc[1] - rootLoc[1] + target.height / 2f).coerceIn(2f, (root.height - 2).coerceAtLeast(2).toFloat())
    dispatchSyntheticTap(root, tapX, tapY)

    // Re-sync overlay after React state / Modal transition completes
    mainHandler.postDelayed({
      hookTopDialogWindowIfNeeded(activity)
      ensureInitialFocus(activity)
      updateOverlay(activity)
    }, 280L)
  }

  private fun dispatchSyntheticTap(root: View, x: Float, y: Float) {
    val now = SystemClock.uptimeMillis()
    val down = MotionEvent.obtain(now, now, MotionEvent.ACTION_DOWN, x, y, 0)
    val up = MotionEvent.obtain(now, now + 35L, MotionEvent.ACTION_UP, x, y, 0)
    try {
      root.dispatchTouchEvent(down)
      root.dispatchTouchEvent(up)
    } catch (_: Throwable) {
    } finally {
      down.recycle()
      up.recycle()
    }
  }

  private class TvFocusOverlayView(ctx: Context) : View(ctx) {
    private var focusRect: RectF? = null
    private var showCursor = false
    private var cx = 0f
    private var cy = 0f

    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      color = Color.parseColor("#10B981")
      strokeWidth = ctx.resources.displayMetrics.density * 3.2f
    }
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      color = Color.argb(110, 16, 185, 129)
      strokeWidth = ctx.resources.displayMetrics.density * 7.5f
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.FILL
      color = Color.argb(32, 16, 185, 129)
    }
    private val cursorFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.FILL
      color = Color.parseColor("#10B981")
    }
    private val cursorRing = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      color = Color.WHITE
      strokeWidth = ctx.resources.displayMetrics.density * 2.2f
    }

    init {
      isClickable = false
      isFocusable = false
      importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun setFocusRect(r: RectF) {
      showCursor = false
      focusRect = r
      invalidate()
    }

    fun setCursor(x: Float, y: Float) {
      showCursor = true
      focusRect = null
      cx = x
      cy = y
      invalidate()
    }

    fun clearAll() {
      showCursor = false
      focusRect = null
      invalidate()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val d = resources.displayMetrics.density
      if (showCursor) {
        canvas.drawCircle(cx, cy, 11f * d, cursorFill)
        canvas.drawCircle(cx, cy, 11f * d, cursorRing)
        return
      }
      val r = focusRect ?: return
      val pad = 2f * d
      val expanded = RectF(r.left - pad, r.top - pad, r.right + pad, r.bottom + pad)
      val rad = 11f * d
      canvas.drawRoundRect(expanded, rad, rad, fillPaint)
      canvas.drawRoundRect(expanded, rad, rad, glowPaint)
      canvas.drawRoundRect(expanded, rad, rad, strokePaint)
    }
  }
}
