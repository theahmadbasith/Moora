package com.moora.pos

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

/**
 * Mengunduh APK rilis resmi lalu memasangnya. Android menolak APK yang ditandatangani kunci lain, dan berkasnya
 * dicocokkan dulu dengan sidik jari SHA-256 dari GitHub supaya unduhan yang rusak tidak pernah dipasang.
 */
class UpdateInstaller(private val activity: MainActivity) {
  companion object {
    private const val TRUSTED = "https://github.com/theahmadbasith/Moora/releases/download/"
    private const val TIMEOUT_MS = 30_000
    private const val MAX_BYTES = 300L * 1024 * 1024
    const val ACTION_STATUS = "com.moora.pos.UPDATE_STATUS"
  }

  @Volatile private var busy = false

  /** Sebelum Android 8 izinnya satu untuk semua aplikasi dan ditanyakan sendiri oleh pemasang sistem. */
  fun allowed(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.packageManager.canRequestPackageInstalls()

  fun openPermission() {
    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
    } else {
      Intent(Settings.ACTION_SECURITY_SETTINGS)
    }
    activity.startActivity(intent)
  }

  fun run(url: String, sha256: String, progress: (Int) -> Unit, done: (Result<Unit>) -> Unit) {
    if (!url.startsWith(TRUSTED)) return done(Result.failure(SecurityException("Alamat pembaruan tidak dikenal.")))
    if (!Regex("[0-9a-f]{64}").matches(sha256)) return done(Result.failure(SecurityException("Sidik jari pembaruan tidak ada.")))
    if (busy) return done(Result.failure(IllegalStateException("Pembaruan sedang diunduh.")))
    busy = true
    thread(name = "moora-update") {
      val result = runCatching {
        val file = download(url, sha256, progress)
        install(file)
      }
      busy = false
      done(result)
    }
  }

  private fun download(url: String, sha256: String, progress: (Int) -> Unit): File {
    val dir = File(activity.cacheDir, "updates").apply { mkdirs() }
    val file = File(dir, "$sha256.apk")
    // Unduhan yang sudah selesai dipakai lagi bila pemasangannya sempat dibatalkan.
    if (file.exists() && hash(file) == sha256) { progress(100); return file }
    dir.listFiles()?.forEach { it.delete() }
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = TIMEOUT_MS
      readTimeout = TIMEOUT_MS
      instanceFollowRedirects = true
    }
    try {
      if (connection.responseCode != 200) throw IOException("Server pembaruan menjawab ${connection.responseCode}. Coba lagi nanti.")
      val total = connection.contentLengthLong
      if (total > MAX_BYTES) throw IOException("Ukuran pembaruan tidak wajar.")
      var received = 0L
      var shown = -1
      connection.inputStream.use { input ->
        file.outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            output.write(buffer, 0, count)
            received += count
            if (received > MAX_BYTES) throw IOException("Ukuran pembaruan tidak wajar.")
            val percent = if (total > 0) (received * 100 / total).toInt() else 0
            if (percent != shown) { shown = percent; progress(percent) }
          }
        }
      }
    } catch (e: IOException) {
      file.delete()
      throw IOException(e.message?.takeIf { it.startsWith("Server") || it.startsWith("Ukuran") } ?: "Unduhan terputus. Periksa internet lalu coba lagi.")
    } finally {
      connection.disconnect()
    }
    if (hash(file) != sha256) {
      file.delete()
      throw SecurityException("Berkas pembaruan tidak cocok dengan rilis resmi, jadi tidak dipasang.")
    }
    return file
  }

  private fun hash(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun install(file: File) {
    val installer = activity.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
      setAppPackageName(activity.packageName)
      setSize(file.length())
      // Setelah sekali dipasang dari sini, Android 12 ke atas mengizinkan pembaruan berikutnya tanpa bertanya lagi.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    installer.openSession(id).use { session ->
      session.openWrite("moora.apk", 0, file.length()).use { output ->
        file.inputStream().use { it.copyTo(output) }
        session.fsync(output)
      }
      val status = Intent(activity, UpdateReceiver::class.java).setAction(ACTION_STATUS)
      // Sistem mengisi hasilnya ke intent ini, jadi harus bisa diubah. Tujuannya tetap kelas milik sendiri.
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
      session.commit(PendingIntent.getBroadcast(activity, id, status, flags).intentSender)
    }
  }
}

/** Menerima hasil pemasangan, dan mengabari setelah versi baru terpasang karena aplikasinya ditutup sistem. */
class UpdateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      val version = context.packageManager.getPackageInfo(context.packageName, 0).versionName
      MooraNotifier.show(context, "Moora POS sudah diperbarui", "Versi $version terpasang. Ketuk untuk membuka.", "/admin", "pembaruan", "sistem")
      return
    }
    if (intent.action != UpdateInstaller.ACTION_STATUS) return
    when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        val confirm: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
          @Suppress("DEPRECATION") intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
        }
        confirm?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      }
      PackageInstaller.STATUS_SUCCESS -> MainActivity.updateStatus("selesai")
      PackageInstaller.STATUS_FAILURE_ABORTED -> MainActivity.updateStatus("batal")
      PackageInstaller.STATUS_FAILURE_STORAGE -> MainActivity.updateStatus("penuh")
      PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> MainActivity.updateStatus("bentrok")
      else -> MainActivity.updateStatus("gagal")
    }
  }
}
