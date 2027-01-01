package com.moora.pos

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.view.View
import android.view.animation.AccelerateDecelerateInterpolator

/** Bidang bidik pemindai: sekelilingnya digelapkan, empat sudut terang, dan garis yang bergerak. */
class ScanFrameView(context: Context, private val square: Boolean) : View(context) {
  private val density = resources.displayMetrics.density
  private val window = RectF()
  private val outside = Path()
  private val scrim = Paint().apply { color = Color.argb(150, 4, 12, 28) }
  private val corner = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = 4 * density
    strokeCap = Paint.Cap.ROUND
    color = Color.WHITE
  }
  private val beam = Paint(Paint.ANTI_ALIAS_FLAG)
  private var progress = 0f
  private val motion = ValueAnimator.ofFloat(0f, 1f).apply {
    duration = 1_800
    repeatMode = ValueAnimator.REVERSE
    repeatCount = ValueAnimator.INFINITE
    interpolator = AccelerateDecelerateInterpolator()
    addUpdateListener { progress = it.animatedValue as Float; invalidate() }
  }

  override fun onAttachedToWindow() { super.onAttachedToWindow(); motion.start() }
  override fun onDetachedFromWindow() { motion.cancel(); super.onDetachedFromWindow() }

  override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
    val wide = (width - 56 * density).coerceAtMost((if (square) 290 else 340) * density)
    val tall = (if (square) wide else wide * 0.62f).coerceAtMost(height * 0.5f)
    val left = (width - wide) / 2
    val top = (height - tall) / 2 - 24 * density
    window.set(left, top, left + wide, top + tall)
    val radius = 24 * density
    outside.reset()
    outside.fillType = Path.FillType.EVEN_ODD
    outside.addRect(0f, 0f, width.toFloat(), height.toFloat(), Path.Direction.CW)
    outside.addRoundRect(window, radius, radius, Path.Direction.CW)
    val blue = Color.rgb(56, 160, 255)
    beam.shader = LinearGradient(
      window.left, 0f, window.right, 0f,
      intArrayOf(Color.TRANSPARENT, blue, blue, Color.TRANSPARENT), floatArrayOf(0f, 0.25f, 0.75f, 1f), Shader.TileMode.CLAMP,
    )
  }

  override fun onDraw(canvas: Canvas) {
    canvas.drawPath(outside, scrim)
    val radius = 24 * density
    val arm = 30 * density
    // Satu sudut digambar empat kali dengan dicerminkan terhadap pusat bidang.
    for (horizontal in intArrayOf(1, -1)) for (vertical in intArrayOf(1, -1)) {
      canvas.save()
      canvas.scale(horizontal.toFloat(), vertical.toFloat(), window.centerX(), window.centerY())
      val path = Path().apply {
        moveTo(window.left, window.top + radius + arm)
        lineTo(window.left, window.top + radius)
        arcTo(RectF(window.left, window.top, window.left + 2 * radius, window.top + 2 * radius), 180f, 90f)
        lineTo(window.left + radius + arm, window.top)
      }
      canvas.drawPath(path, corner)
      canvas.restore()
    }
    val y = window.top + 16 * density + (window.height() - 32 * density) * progress
    canvas.drawRoundRect(window.left + 14 * density, y - density, window.right - 14 * density, y + 1.5f * density, 2 * density, 2 * density, beam)
  }
}
