package com.moora.pos

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.os.Build
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import androidx.core.graphics.PathParser
import kotlin.math.min

/**
 * Layar pembuka. Gambar pertamanya sama persis dengan splash sistem (drawable/moora_splash.xml), jadi peralihannya
 * tidak terlihat. Tulisan "moora" muncul setelah halaman termuat, lalu layar ini memudar saat aplikasi siap dipakai.
 * Semuanya digambar di sini, bukan di halaman web, supaya tidak ada logo yang hilang lalu muncul lagi.
 */
@SuppressLint("ViewConstructor")
class SplashView(context: Context, color: Int) : View(context) {
  private companion object {
    const val M_WIDTH = 340f
    const val M_CENTER = 207f
    const val WORD_WIDTH = 1447f
    const val WORD_CENTER = 760.5f
    const val MIDDLE = 182.5f
    /** Lebar huruf m saat diam dan lebar tulisan "moora" setelah terbuka, dalam dp. */
    const val M_DP = 64f
    const val WORD_DP = 176f
    const val WIPE_FROM = 250f
    const val WIPE_TO = 1500f
    const val WIPE_SOFT = 140f
    const val REVEAL_MS = 950L
    const val HOLD_MS = 350L
    const val FADE_MS = 220L
    const val SPINNER_AFTER_MS = 2_500L

    const val M = "M37 135C37 80 81 35 138 35C165 35 189 43 207 57C225 43 249 35 276 35C333 35 377 80 377 135V291C377 313 360 330 338 330C316 330 299 313 299 291V140C299 125 287 114 272.5 114C258 114 246 125 246 140V292C246 313 229 330 208 330C187 330 169 313 169 292V140C169 125 157 114 142.5 114C128 114 116 125 116 140V291C116 313 98 330 76 330C54 330 37 313 37 291V135Z"
    val WORD = listOf(
      "M677 89C648 55 607 35 561 35C480 35 414 101 414 183C414 264 480 330 561 330C622 330 660 306 693 263C715 235 735 202 754 169L737 158Q731 151 740 147L819 112Q829 109 828 119L826 207Q825 217 817 212L797 199C777 232 755 265 728 290C755 315 791 330 829 330C911 330 977 264 977 183C977 101 911 35 829 35C767 35 722 66 693 115C652 185 620 251 561 251C523 251 492 220 492 182C492 144 523 113 561 113C591 113 616 132 629 162L677 89Z",
      "M1013 183C1013 101 1073 35 1149 35C1172 35 1191 52 1191 74C1191 96 1172 113 1149 113C1117 113 1091 142 1091 182V292C1091 313 1074 330 1052 330C1030 330 1013 313 1013 292V183Z",
      "M1337 35C1418 35 1484 101 1484 183V292C1484 313 1467 330 1445 330C1431 330 1419 323 1412 313C1390 324 1365 330 1337 330C1255 330 1189 264 1189 183C1189 101 1255 35 1337 35ZM1337 113C1298 113 1267 144 1267 182C1267 220 1298 251 1337 251C1375 251 1406 220 1406 182C1406 144 1375 113 1337 113Z",
    )
  }

  private val density = resources.displayMetrics.density
  private val letter = PathParser.createPathFromPathData(M)
  private val word = WORD.map { PathParser.createPathFromPathData(it) }
  private val solid = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = Color.WHITE }
  private val edge = Matrix()
  private val fading = LinearGradient(0f, 0f, WIPE_SOFT, 0f, Color.WHITE, 0x00FFFFFF, Shader.TileMode.CLAMP)
  private val wiped = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = fading }
  private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    this.color = Color.WHITE
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeWidth = 2.5f * density
  }

  private var progress = 0f
  private var reveal: ValueAnimator? = null
  private var revealedAt = 0L
  private var closing = false
  private var onGone: (() -> Unit)? = null

  init {
    setBackgroundColor(color)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  /** Memunculkan tulisannya. Panggilan berikutnya diabaikan. */
  fun play() {
    if (reveal != null || revealedAt != 0L) return
    // Animasi dimatikan di pengaturan perangkat: langsung ke gambar terakhir.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ValueAnimator.areAnimatorsEnabled()) return revealed()
    reveal = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = REVEAL_MS
      interpolator = PathInterpolator(0.65f, 0f, 0.35f, 1f)
      addUpdateListener {
        progress = it.animatedValue as Float
        invalidate()
        if (it.animatedFraction >= 1f) revealed()
      }
      start()
    }
  }

  private fun revealed() {
    if (revealedAt != 0L) return
    progress = 1f
    revealedAt = SystemClock.uptimeMillis()
    invalidate()
    if (closing) fadeOut()
  }

  /** Aplikasi siap. Tulisannya tetap diselesaikan dulu supaya tidak terpotong di tengah. */
  fun close(gone: () -> Unit) {
    if (closing) return
    closing = true
    onGone = gone
    play()
    if (revealedAt != 0L) fadeOut()
  }

  private fun fadeOut() {
    val shown = SystemClock.uptimeMillis() - revealedAt
    animate().alpha(0f).setStartDelay((HOLD_MS - shown).coerceAtLeast(0)).setDuration(FADE_MS).withLayer().withEndAction {
      (parent as? ViewGroup)?.removeView(this)
      onGone?.invoke()
    }.start()
  }

  override fun onDetachedFromWindow() {
    reveal?.cancel()
    super.onDetachedFromWindow()
  }

  /** Sentuhan tidak boleh tembus ke halaman yang belum terlihat. */
  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent) = true

  override fun onDraw(canvas: Canvas) {
    val scale = (M_DP / M_WIDTH + (WORD_DP / WORD_WIDTH - M_DP / M_WIDTH) * progress) * density
    val center = M_CENTER + (WORD_CENTER - M_CENTER) * progress
    canvas.save()
    canvas.translate(width / 2f, height / 2f)
    canvas.scale(scale, scale)
    canvas.translate(-center, -MIDDLE)
    if (progress > 0f) {
      edge.setTranslate(WIPE_FROM + (WIPE_TO - WIPE_FROM) * progress, 0f)
      fading.setLocalMatrix(edge)
      word.forEach { canvas.drawPath(it, wiped) }
    }
    canvas.drawPath(letter, solid)
    canvas.restore()
    drawSpinner(canvas)
  }

  /** Hanya untuk perangkat yang lambat, supaya tidak terlihat macet. */
  private fun drawSpinner(canvas: Canvas) {
    if (revealedAt == 0L || closing) return
    val waited = SystemClock.uptimeMillis() - revealedAt - SPINNER_AFTER_MS
    if (waited < 0) return postInvalidateDelayed(-waited)
    val radius = 11f * density
    val x = width / 2f
    val y = height / 2f + 72f * density
    ring.alpha = (min(1f, waited / 300f) * 230).toInt()
    canvas.drawArc(x - radius, y - radius, x + radius, y + radius, waited * 0.36f % 360f, 270f, false, ring)
    postInvalidateOnAnimation()
  }
}
