package com.moora.pos

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.Settings
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.io.File

/**
 * Jembatan `window.MooraNative`.
 * Pekerjaan yang butuh waktu lewat call(): hasilnya dikirim ke window.__mooraNative(id, ok, nilai),
 * sehingga layar kasir tidak membeku selama mencetak.
 */
class MooraBridge(private val activity: MainActivity, private val webView: WebView) {
  private val printer = BluetoothPrinter(activity)

  private val usb = UsbPrinter(activity)
  private val location = LocationReader(activity)
  private val updater = UpdateInstaller(activity)

  fun close() {
    printer.close()
    usb.close()
    location.stop()
  }

  @JavascriptInterface
  fun call(id: String, method: String, args: String) {
    val input = runCatching { JSONObject(args) }.getOrElse { return reply(id, false, "Permintaan tidak valid.") }
    val result = runCatching {
      when (method) {
        "bluetooth.list" -> withBluetooth(id) { reply(id, true, printer.paired()) }
        "bluetooth.print" -> {
          val data = Base64.decode(input.getString("data"), Base64.DEFAULT)
          withBluetooth(id) { printer.print(input.getString("address"), data) { finish(id, it) } }
        }
        "bluetooth.settings" -> {
          activity.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
          reply(id, true, true)
        }
        "usb.list" -> reply(id, true, usb.list())
        "usb.print" -> usb.print(input.getString("address"), Base64.decode(input.getString("data"), Base64.DEFAULT)) { finish(id, it) }
        "network.allow" -> allowLocalNetwork(id)
        "scan" -> scan(id, input)
        "notify.state" -> reply(id, true, MooraNotifier.allowed(activity))
        "notify.ask" -> askNotifications(id)
        "notify.show" -> reply(id, true, MooraNotifier.show(
          activity, input.getString("title"), input.optString("body"), input.optString("url", "/admin"), input.optString("tag", "kabar"), input.optString("kind", "sistem"),
        ))
        "notify.clear" -> { MooraNotifier.clear(activity); reply(id, true, true) }
        "notify.settings" -> { activity.startActivity(MooraNotifier.settingsIntent(activity)); reply(id, true, true) }
        "notify.url" -> reply(id, true, activity.takeLaunchUrl() ?: JSONObject.NULL)
        "push.token" -> pushToken(id)
        "location.get" -> location(id)
        "location.watch" -> watchLocation(id)
        "location.stop" -> { activity.runOnUiThread { location.stop() }; reply(id, true, true) }
        "update.allowed" -> reply(id, true, updater.allowed())
        "update.permission" -> { updater.openPermission(); reply(id, true, true) }
        "update.announce" -> reply(id, true, UpdateCheckJob.announce(activity, input.getString("version")))
        "update.install" -> updater.run(
          input.getString("url"), input.getString("sha256"),
          { percent -> send("window.__mooraUpdate&&window.__mooraUpdate({percent:$percent})") },
          { result -> result.fold({ reply(id, true, true) }, { reply(id, false, it.message ?: "Pembaruan gagal dipasang.") }) },
        )
        "widget.save" -> { WidgetStore.save(activity, input); reply(id, true, true) }
        "widget.sales" -> { WidgetStore.saveSales(activity, input); reply(id, true, true) }
        "widget.clear" -> { WidgetStore.clear(activity); reply(id, true, true) }
        "widget.pin" -> reply(id, true, WidgetStore.pin(activity, input.optString("kind", "menu")))
        "widget.installed" -> reply(id, true, WidgetStore.installed(activity))
        else -> reply(id, false, "Fitur $method belum didukung versi aplikasi ini.")
      }
    }
    result.onFailure { reply(id, false, it.message ?: "Terjadi kesalahan.") }
  }

  private fun finish(id: String, result: Result<Unit>) = result.fold(
    { reply(id, true, true) }, { reply(id, false, it.message ?: "Gagal mencetak.") },
  )

  private fun withBluetooth(id: String, run: () -> Unit) {
    val guarded = { runCatching(run).onFailure { reply(id, false, it.message ?: "Bluetooth bermasalah.") }; Unit }
    if (printer.hasPermission()) return guarded()
    activity.requestPermissions(printer.permissions) { granted ->
      if (granted) guarded() else reply(id, false, "Izin Bluetooth ditolak. Aktifkan lewat Pengaturan aplikasi.")
    }
  }

  /** Mulai Android 17, menghubungi printer di jaringan Wi-Fi butuh izin pengguna. */
  private fun allowLocalNetwork(id: String) {
    val permission = "android.permission.ACCESS_LOCAL_NETWORK"
    if (Build.VERSION.SDK_INT < 37 || activity.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
      return reply(id, true, true)
    }
    activity.requestPermissions(listOf(permission)) { granted ->
      if (granted) reply(id, true, true) else reply(id, false, "Izin jaringan lokal ditolak. Aktifkan lewat Pengaturan aplikasi.")
    }
  }

  private fun askNotifications(id: String) {
    if (MooraNotifier.allowed(activity)) return reply(id, true, true)
    // Sebelum Android 13 tidak ada dialog izin; yang mematikannya hanya halaman pengaturan.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return reply(id, true, false)
    activity.requestPermissions(listOf(Manifest.permission.POST_NOTIFICATIONS)) { reply(id, true, MooraNotifier.allowed(activity)) }
  }

  /** Alamat perangkat ini di FCM. Kosong bila aplikasi dibuat tanpa konfigurasi Firebase Android. */
  private fun pushToken(id: String) {
    if (FirebaseApp.getApps(activity).isEmpty()) return reply(id, true, "")
    FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
      if (task.isSuccessful) reply(id, true, task.result ?: "") else reply(id, false, task.exception?.message ?: "Token notifikasi gagal dibuat.")
    }
  }

  private fun location(id: String) {
    val read = {
      activity.runOnUiThread {
        runCatching {
          location.read { result ->
            result.fold(
              { reply(id, true, position(it)) },
              { reply(id, false, it.message ?: "Lokasi belum ditemukan.") },
            )
          }
        }.onFailure { reply(id, false, it.message ?: "Lokasi belum ditemukan.") }
      }
    }
    if (location.hasPermission()) return read()
    activity.requestPermissions(location.permissions) {
      if (location.hasPermission()) read() else reply(id, false, "Izin lokasi ditolak. Aktifkan lewat Pengaturan aplikasi.")
    }
  }

  /** Posisi terus-menerus untuk penunjuk jalan. Berhenti sendiri saat halaman memanggil location.stop. */
  private fun watchLocation(id: String) {
    val start = {
      activity.runOnUiThread {
        runCatching {
          location.watch { send("window.__mooraLocation&&window.__mooraLocation(${position(it)})") }
        }.fold({ reply(id, true, true) }, { reply(id, false, it.message ?: "Lokasi belum ditemukan.") })
      }
    }
    if (location.hasPermission()) return start()
    activity.requestPermissions(location.permissions) {
      if (location.hasPermission()) start() else reply(id, false, "Izin lokasi ditolak. Aktifkan lewat Pengaturan aplikasi.")
    }
  }

  private fun position(at: Location): JSONObject = JSONObject()
    .put("latitude", at.latitude).put("longitude", at.longitude).put("accuracy", at.accuracy.toDouble())
    .put("mock", LocationReader.isMock(at))
    .put("heading", if (at.hasBearing()) at.bearing.toDouble() else JSONObject.NULL)
    .put("speed", if (at.hasSpeed()) at.speed.toDouble() else JSONObject.NULL)

  private fun send(script: String) { webView.post { webView.evaluateJavascript(script, null) } }

  private fun scan(id: String, input: JSONObject) {
    activity.startScan(input.optString("title", "Pindai kode"), input.optBoolean("qrOnly")) { result ->
      val value = result.data?.getStringExtra(ScannerActivity.RESULT)
      val error = result.data?.getStringExtra(ScannerActivity.ERROR)
      when {
        result.resultCode == Activity.RESULT_OK && value != null -> reply(id, true, value)
        error != null -> reply(id, false, error)
        else -> reply(id, true, JSONObject.NULL) // Dibatalkan pengguna.
      }
    }
  }

  private fun reply(id: String, ok: Boolean, value: Any) {
    val json = when (value) { is String -> JSONObject.quote(value); else -> value.toString() }
    // U+2028 dan U+2029 sah di JSON tetapi memutus baris di JavaScript lama.
    val safe = json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    webView.post { webView.evaluateJavascript("window.__mooraNative&&window.__mooraNative(${JSONObject.quote(id)},$ok,$safe)", null) }
  }

  // ── Panggilan ringan dan langsung ──────────────────────────────────────

  @JavascriptInterface
  fun vibrate(durationMs: Int) {
    val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
      @Suppress("DEPRECATION") (activity.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
    }
    val length = durationMs.coerceIn(1, 2000).toLong()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator.vibrate(VibrationEffect.createOneShot(length, VibrationEffect.DEFAULT_AMPLITUDE))
    } else {
      @Suppress("DEPRECATION") vibrator.vibrate(length)
    }
  }

  @JavascriptInterface
  fun setSystemBars(payload: String) {
    val dark = runCatching { JSONObject(payload).optBoolean("dark") }.getOrDefault(false)
    activity.runOnUiThread { activity.setSystemBars(dark) }
  }

  @JavascriptInterface
  fun getInsets(): String = activity.insets

  @JavascriptInterface
  fun playSplash() = activity.playSplash()

  @JavascriptInterface
  fun hideSplash() = activity.hideSplash()

  /** Warna tema untuk layar pembuka berikutnya. */
  @JavascriptInterface
  fun setSplash(hue: String) = activity.runOnUiThread { SplashTheme.save(activity, hue) }

  @JavascriptInterface
  fun keepAwake(on: Boolean) = activity.runOnUiThread {
    val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    if (on) activity.window.addFlags(flag) else activity.window.clearFlags(flag)
  }

  private fun cacheFile(name: String): File {
    val dir = File(activity.cacheDir, "shared").apply { mkdirs() }
    // Nama berkas berasal dari halaman web; buang jalur agar tidak menulis di luar folder ini.
    return File(dir, File(name).name.ifBlank { "berkas" })
  }

  @JavascriptInterface
  fun shareFile(payload: String): String = runCatching {
    val input = JSONObject(payload)
    val file = cacheFile(input.optString("fileName", "berkas.png"))
    val dataUrl = input.optString("dataUrl")
    if (dataUrl.isNotEmpty()) file.writeBytes(Base64.decode(dataUrl.substringAfter("base64,"), Base64.DEFAULT))
    else file.writeText(input.getString("html"))
    val mime = when (file.extension.lowercase()) {
      "png" -> "image/png"
      "jpg", "jpeg" -> "image/jpeg"
      "pdf" -> "application/pdf"
      "html" -> "text/html"
      "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      else -> "application/octet-stream"
    }
    val title = input.optString("title", file.name)
    val intent = Intent(Intent.ACTION_SEND).setType(mime)
      .putExtra(Intent.EXTRA_STREAM, FileProvider.getUriForFile(activity, "${activity.packageName}.moorafiles", file))
      .putExtra(Intent.EXTRA_SUBJECT, title)
      .putExtra(Intent.EXTRA_TEXT, input.optString("text"))
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    if (input.optString("app") == "whatsapp") {
      // Langsung membuka percakapan pelanggan bila nomornya dicatat.
      input.optString("phone").takeIf { it.isNotEmpty() }?.let { intent.putExtra("jid", "$it@s.whatsapp.net") }
      // WhatsApp biasa didahulukan, lalu WhatsApp Business.
      listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { name ->
        runCatching { activity.startActivity(Intent(intent).setPackage(name)) }.isSuccess
      } ?: error("WhatsApp belum terpasang di perangkat ini.")
    } else {
      activity.startActivity(Intent.createChooser(intent, title))
    }
    "ok"
  }.getOrElse { "error: ${it.message}" }

  /** Cetak lewat layanan Android: printer USB, printer kantor, atau simpan PDF. */
  @JavascriptInterface
  fun printHtml(html: String, title: String) = activity.runOnUiThread {
    val page = WebView(activity)
    page.webViewClient = object : WebViewClient() {
      override fun onPageFinished(view: WebView, url: String) {
        val name = title.ifBlank { "Moora POS" }
        (activity.getSystemService(Context.PRINT_SERVICE) as PrintManager)
          .print(name, view.createPrintDocumentAdapter(name), PrintAttributes.Builder().build())
      }
    }
    page.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
  }
}
