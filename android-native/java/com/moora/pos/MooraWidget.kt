package com.moora.pos

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.Icon
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * Isi widget disimpan di perangkat oleh halaman Pengaturan. Widget tidak pernah menghubungi server sendiri:
 * angka penjualannya dikirim aplikasi, sehingga tidak menambah biaya baca database.
 */
object WidgetStore {
  private const val FILE = "moora_widget"
  private const val MAX_ITEMS = 8

  class Item(val label: String, val url: String, val icon: Bitmap?)
  class Look(val background: Int, val chip: Int, val text: Int, val soft: Int)

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun save(context: Context, config: JSONObject) {
    prefs(context).edit().putString("config", config.toString()).apply()
    updateAll(context)
    updateShortcuts(context)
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

  fun sales(context: Context): JSONObject = read(context, "sales")
  fun showsSales(context: Context): Boolean = read(context, "config").optBoolean("showSales")

  fun items(context: Context): List<Item> {
    val list = read(context, "config").optJSONArray("items") ?: JSONArray()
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
    return Look(color("background", "#FFFFFF"), color("chip", "#E8EFFB"), color("text", "#0F172A"), color("soft", "#64748B"))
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

/** Kisi menu cepat. Barisnya menyesuaikan tinggi widget yang ditarik pengguna. */
class ShortcutWidget : AppWidgetProvider() {
  private companion object {
    val CELLS = intArrayOf(R.id.cell_0, R.id.cell_1, R.id.cell_2, R.id.cell_3, R.id.cell_4, R.id.cell_5, R.id.cell_6, R.id.cell_7)
    val CHIPS = intArrayOf(R.id.chip_0, R.id.chip_1, R.id.chip_2, R.id.chip_3, R.id.chip_4, R.id.chip_5, R.id.chip_6, R.id.chip_7)
    val ICONS = intArrayOf(R.id.icon_0, R.id.icon_1, R.id.icon_2, R.id.icon_3, R.id.icon_4, R.id.icon_5, R.id.icon_6, R.id.icon_7)
    val LABELS = intArrayOf(R.id.label_0, R.id.label_1, R.id.label_2, R.id.label_3, R.id.label_4, R.id.label_5, R.id.label_6, R.id.label_7)
    const val TWO_ROWS_DP = 130
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = ids.forEach { draw(context, manager, it) }
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(context, manager, id)

  private fun draw(context: Context, manager: AppWidgetManager, id: Int) {
    val views = RemoteViews(context.packageName, R.layout.moora_widget_menu)
    val look = WidgetStore.look(context)
    val items = WidgetStore.items(context)
    val height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
    val shown = if (height in 1 until TWO_ROWS_DP) items.take(4) else items
    views.setInt(R.id.background, "setColorFilter", look.background)
    views.setViewVisibility(R.id.empty, if (items.isEmpty()) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.row_0, if (items.isEmpty()) View.GONE else View.VISIBLE)
    views.setViewVisibility(R.id.row_1, if (shown.size > 4) View.VISIBLE else View.GONE)
    views.setTextColor(R.id.empty, look.soft)
    views.setOnClickPendingIntent(R.id.empty, WidgetStore.open(context, "/admin", 7000))
    for (index in CELLS.indices) {
      val item = shown.getOrNull(index)
      // Sel kosong tetap memakan tempat supaya ikon di baris yang sama tidak melebar.
      views.setViewVisibility(CELLS[index], if (item == null) View.INVISIBLE else View.VISIBLE)
      if (item == null) continue
      views.setInt(CHIPS[index], "setColorFilter", look.chip)
      if (item.icon != null) views.setImageViewBitmap(ICONS[index], item.icon)
      views.setTextViewText(LABELS[index], item.label)
      views.setTextColor(LABELS[index], look.text)
      views.setContentDescription(CELLS[index], item.label)
      views.setOnClickPendingIntent(CELLS[index], WidgetStore.open(context, item.url, 7100 + index))
    }
    manager.updateAppWidget(id, views)
  }
}

/** Penjualan hari ini menurut aplikasi terakhir kali dibuka. Jam pembaruannya selalu ditulis supaya tidak menyesatkan. */
class SalesWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = ids.forEach { id ->
    val views = RemoteViews(context.packageName, R.layout.moora_widget_sales)
    val look = WidgetStore.look(context)
    val sales = WidgetStore.sales(context)
    val visible = WidgetStore.showsSales(context) && sales.has("total")
    views.setInt(R.id.background, "setColorFilter", look.background)
    views.setTextViewText(R.id.title, if (visible) sales.optString("title", "Penjualan hari ini") else "Penjualan hari ini")
    views.setTextViewText(R.id.total, if (visible) sales.optString("total") else "Disembunyikan")
    views.setTextViewText(R.id.note, if (visible) sales.optString("note") else "Nyalakan di Pengaturan, Widget")
    views.setTextViewText(R.id.updated, if (visible) sales.optString("updated") else "")
    views.setTextColor(R.id.title, look.soft)
    views.setTextColor(R.id.total, look.text)
    views.setTextColor(R.id.note, look.soft)
    views.setTextColor(R.id.updated, look.soft)
    views.setOnClickPendingIntent(R.id.root, WidgetStore.open(context, if (visible) "/admin/reports" else "/admin/settings?tab=widget", 7200))
    manager.updateAppWidget(id, views)
  }
}
