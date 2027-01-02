package com.moora.pos

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.SizeF
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.File

/**
 * Hanya ada di APK uji. Memasang widget Moora lewat AppWidgetHost seperti peluncur sungguhan, menarik ukurannya,
 * lalu menyimpan gambarnya. Butuh `appwidget grantbind`.
 */
class WidgetLab : Activity() {
  private val host by lazy { AppWidgetHost(this, 7) }
  private val main = Handler(Looper.getMainLooper())
  private val sizes = listOf(64 to 64, 140 to 64, 320 to 64, 160 to 150, 320 to 130, 320 to 220, 320 to 320, 620 to 200)

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    val name = intent.getStringExtra("nama") ?: "widget"
    intent.getStringExtra("isi")?.let { WidgetStore.save(this, JSONObject(it)) }
    intent.getStringExtra("jual")?.let { WidgetStore.saveSales(this, JSONObject(it)) }
    val frame = FrameLayout(this).apply { setBackgroundColor(Color.rgb(120, 144, 156)) }
    setContentView(frame)
    host.startListening()
    val manager = AppWidgetManager.getInstance(this)
    val jobs = ArrayDeque<() -> Unit>()
    for ((kind, provider) in listOf("menu" to ShortcutWidget::class.java, "jual" to SalesWidget::class.java)) {
      val id = host.allocateAppWidgetId()
      check(manager.bindAppWidgetIdIfAllowed(id, ComponentName(this, provider))) { "izin memasang widget belum diberikan" }
      val info = manager.getAppWidgetInfo(id)
      checkNotNull(info.loadPreviewImage(this, 0)) { "gambar pratinjau $kind kosong" }
      val view = host.createView(this, id, info)
      for ((w, h) in sizes) jobs += {
        frame.removeAllViews()
        frame.addView(view, ViewGroup.LayoutParams(dp(w), dp(h)))
        view.updateAppWidgetSize(Bundle(), listOf(SizeF(w.toFloat(), h.toFloat())))
        main.postDelayed({ save("$name-$kind-${w}x$h", view); jobs.removeFirstOrNull()?.invoke() }, 900)
      }
      jobs += {
        frame.removeAllViews()
        val preview = LayoutInflater.from(this).inflate(info.previewLayout, frame, false)
        frame.addView(preview, ViewGroup.LayoutParams(dp(320), dp(150)))
        main.postDelayed({ save("$name-$kind-pratinjau", preview); jobs.removeFirstOrNull()?.invoke() }, 300)
      }
    }
    jobs += { Log.i("WidgetLab", "selesai $name"); finish() }
    main.postDelayed({ jobs.removeFirst().invoke() }, 1_000)
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private fun save(name: String, view: View) {
    if (view is AppWidgetHostView) checkNotNull(view.getChildAt(0)) { "$name kosong" }
    val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
    view.draw(Canvas(picture))
    val colors = HashSet<Int>()
    for (x in 0 until picture.width step 3) for (y in 0 until picture.height step 3) colors += picture.getPixel(x, y)
    check(colors.size > 6) { "$name hanya kotak polos" }
    File(getExternalFilesDir(null), "$name.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    Log.i("WidgetLab", "gambar $name")
  }

  override fun onDestroy() {
    host.stopListening()
    host.deleteHost()
    super.onDestroy()
  }
}
