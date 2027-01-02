package com.moora.pos

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.Icon
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.util.SizeF
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Isi widget disimpan di perangkat oleh halaman Pengaturan. Widget tidak pernah menghubungi server sendiri:
 * angka penjualannya dikirim aplikasi, sehingga tidak menambah biaya baca database.
 */
object WidgetStore {
  private const val FILE = "moora_widget"
  private const val MAX_ITEMS = 8

  /** `drawing` dipakai pilihan bawaan, `icon` dikirim halaman Pengaturan. */
  class Item(val label: String, val url: String, val icon: Bitmap?, val drawing: Int = 0)
  class Look(val background: Int, val chip: Int, val icon: Int, val text: Int, val soft: Int)

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun save(context: Context, config: JSONObject) {
    prefs(context).edit().putString("config", config.toString()).apply()
    updateAll(context)
    updateShortcuts(context)
    WidgetPreviews.publish(context)
  }

  fun saveSales(context: Context, sales: JSONObject) {
    val next = sales.toString()
    if (prefs(context).getString("sales", null) == next) return
    prefs(context).edit().putString("sales", next).apply()
    updateAll(context)
  }

  /** Dipanggil saat akun keluar: angka penjualan dan menu akun itu tidak boleh tertinggal di layar utama. */
  fun clear(context: Context) {
    prefs(context).edit().clear().apply()
    updateAll(context)
    updateShortcuts(context)
  }

  private fun read(context: Context, key: String): JSONObject =
    runCatching { JSONObject(prefs(context).getString(key, "{}") ?: "{}") }.getOrDefault(JSONObject())

  /** Halaman Pengaturan sudah pernah mengirim pilihannya. */
  fun ready(context: Context): Boolean = prefs(context).contains("config")
  fun sales(context: Context): JSONObject = read(context, "sales")
  fun showsSales(context: Context): Boolean = read(context, "config").optBoolean("showSales")

  /** Sebelum aplikasi dibuka pertama kali, widget tetap berisi menu umum, bukan kotak kosong. */
  private fun standard(context: Context) = listOf(
    Item(context.getString(R.string.moora_widget_kasir), "/admin/cashier", null, R.drawable.moora_widget_kasir),
    Item(context.getString(R.string.moora_widget_pesanan), "/admin/orders", null, R.drawable.moora_widget_pesanan),
    Item(context.getString(R.string.moora_widget_riwayat), "/admin/history", null, R.drawable.moora_widget_riwayat),
    Item(context.getString(R.string.moora_widget_laporan), "/admin/reports", null, R.drawable.moora_widget_laporan),
  )

  fun items(context: Context): List<Item> {
    val list = read(context, "config").optJSONArray("items") ?: return standard(context)
    return (0 until minOf(list.length(), MAX_ITEMS)).mapNotNull { index ->
      val item = list.optJSONObject(index) ?: return@mapNotNull null
      val url = item.optString("url")
      // Hanya halaman di dalam aplikasi yang boleh dibuka dari layar utama.
      if (!url.startsWith("/admin")) return@mapNotNull null
      Item(item.optString("label"), url, bitmap(item.optString("icon")))
    }
  }

  private fun bitmap(dataUrl: String): Bitmap? = runCatching {
    val bytes = Base64.decode(dataUrl.substringAfter("base64,"), Base64.DEFAULT)
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
  }.getOrNull()

  fun look(context: Context): Look {
    val colors = read(context, "config").optJSONObject("colors") ?: JSONObject()
    fun color(name: String, fallback: String) = runCatching { Color.parseColor(colors.optString(name, fallback)) }.getOrDefault(Color.parseColor(fallback))
    return Look(color("background", "#173778"), color("chip", "#254D9D"), color("icon", "#FFFFFF"), color("text", "#FFFFFF"), color("soft", "#E5EAF5"))
  }

  fun open(context: Context, url: String, code: Int): PendingIntent {
    val intent = Intent(context, MainActivity::class.java)
      .setAction("moora.widget.$url")
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      .putExtra(MooraNotifier.EXTRA_URL, url)
    return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun updateAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    for (provider in listOf(ShortcutWidget::class.java, SalesWidget::class.java)) {
      val ids = manager.getAppWidgetIds(ComponentName(context, provider))
      if (ids.isNotEmpty()) context.sendBroadcast(
        Intent(context, provider).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids),
      )
    }
  }

  /** Menu yang muncul saat ikon aplikasi ditekan lama. Isinya empat pilihan pertama. */
  private fun updateShortcuts(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return
    val manager = context.getSystemService(ShortcutManager::class.java) ?: return
    runCatching {
      val limit = minOf(4, manager.maxShortcutCountPerActivity)
      manager.dynamicShortcuts = items(context).take(limit).mapIndexed { index, item ->
        ShortcutInfo.Builder(context, item.url)
          .setShortLabel(item.label.ifBlank { "Moora" })
          .setRank(index)
          .setIcon(item.icon?.let { Icon.createWithBitmap(it) } ?: Icon.createWithResource(context, R.mipmap.ic_launcher))
          .setIntent(
            Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
              .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
              .putExtra(MooraNotifier.EXTRA_URL, item.url),
          )
          .build()
      }
    }
  }

  /** Meminta peluncur memasang widget. False bila peluncurnya tidak mendukung. */
  fun pin(context: Context, kind: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val manager = AppWidgetManager.getInstance(context) ?: return false
    if (!manager.isRequestPinAppWidgetSupported) return false
    val provider = if (kind == "penjualan") SalesWidget::class.java else ShortcutWidget::class.java
    return manager.requestPinAppWidget(ComponentName(context, provider), null, null)
  }

  fun installed(context: Context): JSONObject {
    val manager = AppWidgetManager.getInstance(context)
    fun count(provider: Class<*>) = manager?.getAppWidgetIds(ComponentName(context, provider))?.size ?: 0
    return JSONObject().put("menu", count(ShortcutWidget::class.java)).put("penjualan", count(SalesWidget::class.java))
  }
}

/** Menggambar widget untuk setiap ukuran yang dipakai peluncur, termasuk saat layar diputar. */
private fun show(context: Context, manager: AppWidgetManager, id: Int, draw: (Float, Float) -> RemoteViews) {
  val options = manager.getAppWidgetOptions(id)
  fun size(key: String, fallback: Int) = options.getInt(key, 0).let { if (it > 0) it else fallback }.toFloat()
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    @Suppress("DEPRECATION")
    val sizes = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty().distinct().take(8)
    if (sizes.isNotEmpty()) return manager.updateAppWidget(id, RemoteViews(sizes.associateWith { draw(it.width, it.height) }))
  }
  val info = manager.getAppWidgetInfo(id)
  val density = context.resources.displayMetrics.density
  val wide = ((info?.minWidth ?: 0) / density).toInt().coerceAtLeast(110)
  val tall = ((info?.minHeight ?: 0) / density).toInt().coerceAtLeast(56)
  val upright = draw(size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, wide), size(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, tall))
  val sideways = draw(size(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, wide), size(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, tall))
  manager.updateAppWidget(id, RemoteViews(sideways, upright))
}

/** Kisi menu cepat. Jumlah kolom, baris, dan besar ikonnya mengikuti ukuran yang ditarik pengguna. */
class ShortcutWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
    ids.forEach { id -> show(context, manager, id) { w, h -> views(context, w, h) } }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    onUpdate(context, manager, intArrayOf(id))

  companion object {
    private const val PADDING_DP = 16f
    /** Ruang terkecil untuk satu ikon yang masih nyaman ditekan. */
    private const val CELL_DP = 48f

    /** Jumlah kolom yang membuat tiap ikon mendapat ruang paling lega. */
    fun columns(width: Float, height: Float, count: Int): Int {
      val maxColumns = (width / CELL_DP).toInt().coerceIn(1, count)
      return (1..maxColumns).maxByOrNull { columns ->
        val rows = (count + columns - 1) / columns
        // Label butuh ruang ke bawah, jadi tinggi dihitung sedikit lebih kecil.
        minOf(width / columns, height / rows * 0.85f)
      } ?: 1
    }

    fun views(context: Context, width: Float, height: Float): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.moora_widget_menu)
      val look = WidgetStore.look(context)
      val all = WidgetStore.items(context)
      views.setInt(R.id.background, "setColorFilter", look.background)
      views.setTextColor(R.id.empty, look.soft)
      views.setViewVisibility(R.id.empty, if (all.isEmpty()) View.VISIBLE else View.GONE)
      views.setOnClickPendingIntent(R.id.empty, WidgetStore.open(context, "/admin/settings?tab=widget", 7000))
      views.removeAllViews(R.id.rows)
      if (all.isEmpty()) return views

      val roomWide = (width - PADDING_DP).coerceAtLeast(CELL_DP)
      val roomTall = (height - PADDING_DP).coerceAtLeast(CELL_DP)
      val fits = (roomWide / CELL_DP).toInt().coerceAtLeast(1) * (roomTall / CELL_DP).toInt().coerceAtLeast(1)
      val items = all.take(fits)
      val columns = columns(roomWide, roomTall, items.size)
      val rows = items.chunked(columns)
      val cellWide = roomWide / columns
      val cellTall = roomTall / rows.size
      val layout = when {
        cellWide >= 92 && cellTall >= 100 -> R.layout.moora_widget_cell_large
        cellWide >= 58 && cellTall >= 66 -> R.layout.moora_widget_cell_normal
        else -> R.layout.moora_widget_cell_small
      }
      rows.forEachIndexed { line, part ->
        val row = RemoteViews(context.packageName, R.layout.moora_widget_row)
        part.forEachIndexed { index, item -> row.addView(R.id.row, cell(context, layout, item, look, 7100 + line * columns + index)) }
        // Baris terakhir yang tidak penuh tetap sejajar dengan baris di atasnya.
        repeat(columns - part.size) { row.addView(R.id.row, RemoteViews(context.packageName, R.layout.moora_widget_blank)) }
        views.addView(R.id.rows, row)
      }
      return views
    }

    private fun cell(context: Context, layout: Int, item: WidgetStore.Item, look: WidgetStore.Look, code: Int): RemoteViews {
      val views = RemoteViews(context.packageName, layout)
      views.setInt(R.id.chip, "setColorFilter", look.chip)
      if (item.icon != null) views.setImageViewBitmap(R.id.icon, item.icon)
      else if (item.drawing != 0) {
        views.setImageViewResource(R.id.icon, item.drawing)
        views.setInt(R.id.icon, "setColorFilter", look.icon)
      }
      if (layout != R.layout.moora_widget_cell_small) {
        views.setTextViewText(R.id.label, item.label)
        views.setTextColor(R.id.label, look.text)
      }
      views.setContentDescription(R.id.cell, item.label)
      views.setOnClickPendingIntent(R.id.cell, WidgetStore.open(context, item.url, code))
      return views
    }
  }
}

/**
 * Penjualan hari ini menurut aplikasi terakhir kali dibuka. Jam pembaruannya selalu ditulis, dan angka kemarin
 * tidak pernah tampil sebagai angka hari ini.
 */
class SalesWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
    ids.forEach { id -> show(context, manager, id) { w, h -> views(context, w, h) } }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    onUpdate(context, manager, intArrayOf(id))

  companion object {
    private fun today(): String =
      SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("Asia/Jakarta") }.format(Date())

    fun views(context: Context, width: Float, height: Float): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.moora_widget_sales)
      val sales = WidgetStore.sales(context)
      val known = sales.has("total")
      val visible = known && WidgetStore.showsSales(context)
      val fresh = visible && sales.optString("day") == today()
      val title = if (visible) sales.optString("title") else context.getString(R.string.moora_widget_sales)
      val small = width < 100
      val total = when {
        fresh -> sales.optString("total").let { if (small) short(it) else it }
        small -> context.getString(R.string.moora_widget_open_short)
        visible || !WidgetStore.ready(context) -> context.getString(R.string.moora_widget_open)
        else -> context.getString(R.string.moora_widget_hidden)
      }
      val note = when {
        fresh -> sales.optString("note")
        visible -> context.getString(R.string.moora_widget_stale)
        !WidgetStore.ready(context) -> context.getString(R.string.moora_widget_open_note)
        else -> context.getString(R.string.moora_widget_hidden_note)
      }
      views.setTextViewText(R.id.title, title)
      views.setTextViewText(R.id.total, total)
      views.setTextViewText(R.id.note, note)
      views.setTextViewText(R.id.updated, sales.optString("updated"))
      views.setTextViewText(R.id.count, sales.optString("count"))
      views.setTextViewText(R.id.average, sales.optString("average"))
      paint(context, views)
      // Yang paling penting tetap muat di ukuran terkecil: judul dan totalnya.
      val stats = fresh && height >= 150 && width >= 170
      fun shown(id: Int, on: Boolean) = views.setViewVisibility(id, if (on) View.VISIBLE else View.GONE)
      shown(R.id.title, height >= 64)
      shown(R.id.note, height >= 92 && !stats)
      shown(R.id.stats, stats)
      shown(R.id.updated, fresh && height >= 112)
      val side = (if (height < 92 || width < 140) 10 else if (height >= 150 && width >= 220) 18 else 14) * context.resources.displayMetrics.density
      val room = (width - 2 * side / context.resources.displayMetrics.density).coerceAtLeast(1f)
      views.setTextViewTextSize(R.id.total, TypedValue.COMPLEX_UNIT_DIP, fit(total, room, if (height < 130) 24f else 30f))
      views.setViewPadding(R.id.content, side.toInt(), (side * 0.7f).toInt(), side.toInt(), (side * 0.7f).toInt())
      val page = if (visible) "/admin/reports" else if (WidgetStore.ready(context)) "/admin/settings?tab=widget" else "/admin"
      views.setOnClickPendingIntent(R.id.root, WidgetStore.open(context, page, 7200))
      return views
    }

    /** Ukuran huruf terbesar yang membuat angkanya muat utuh. Angka uang tidak boleh terpotong. */
    private fun fit(text: String, room: Float, largest: Float): Float {
      val pen = Paint().apply { typeface = Typeface.DEFAULT_BOLD; textSize = 100f }
      return (room * 0.96f / (pen.measureText(text) / 100f)).coerceIn(9f, largest)
    }

    /** "Rp 12.345.000" menjadi "12,3 jt" untuk widget satu kotak. Dibulatkan ke bawah supaya tidak melebihi aslinya. */
    private fun short(text: String): String {
      val value = text.filter { it.isDigit() }.toLongOrNull() ?: return text
      val (unit, name) = when {
        value >= 1_000_000_000 -> 1_000_000_000L to "M"
        value >= 1_000_000 -> 1_000_000L to "jt"
        value >= 1_000 -> 1_000L to "rb"
        else -> return value.toString()
      }
      val tenths = value * 10 / unit
      return if (tenths >= 1_000 || tenths % 10 == 0L) "${tenths / 10} $name" else "${tenths / 10},${tenths % 10} $name"
    }

    fun paint(context: Context, views: RemoteViews) {
      val look = WidgetStore.look(context)
      views.setInt(R.id.background, "setColorFilter", look.background)
      for (id in intArrayOf(R.id.total, R.id.count, R.id.average)) views.setTextColor(id, look.text)
      for (id in intArrayOf(R.id.title, R.id.note, R.id.updated, R.id.count_label, R.id.average_label)) views.setTextColor(id, look.soft)
    }
  }
}

/** Android 15 ke atas: pratinjau di daftar widget memakai menu dan warna toko yang sebenarnya. */
object WidgetPreviews {
  fun publish(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
    // Android membatasi seberapa sering pratinjau boleh diganti; yang lama tetap dipakai bila ditolak.
    runCatching {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val home = AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN
      if (WidgetStore.items(context).isNotEmpty())
        manager.setWidgetPreview(ComponentName(context, ShortcutWidget::class.java), home, ShortcutWidget.views(context, 320f, 180f))
      // Selalu angka contoh: daftar widget bisa dilihat siapa pun.
      val sample = RemoteViews(context.packageName, R.layout.moora_widget_sales_preview).also { SalesWidget.paint(context, it) }
      manager.setWidgetPreview(ComponentName(context, SalesWidget::class.java), home, sample)
    }
  }
}
