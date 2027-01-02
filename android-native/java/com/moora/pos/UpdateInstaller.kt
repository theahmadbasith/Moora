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
import kotlin.concurrent.thread

/**
 * Mengunduh APK rilis resmi lalu memasangnya. Android menolak APK yang ditandatangani kunci lain, dan berkasnya
 * dicocokkan dulu dengan sidik jari SHA-256 dari GitHub supaya unduhan yang rusak tidak pernah dipasang.
 */
class UpdateInstaller(private val activity: MainActivity) {
  companion object {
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
    if (busy) return done(Result.failure(IllegalStateException("Pembaruan sedang diunduh.")))
    busy = true
    thread(name = "moora-update") {
      val result = runCatching {
        UpdateFiles.watcher = progress
        install(UpdateFiles.get(activity, url, sha256))
      }
      UpdateFiles.watcher = null
      busy = false
      done(result)
    }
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
      MooraNotifier.show(context, "Moora POS sudah diperbarui", "Versi $version terpasang. Ketuk untuk membuka.", "/admin", UpdateCheckJob.TAG, "sistem")
      UpdateFiles.clear(context)
      UpdateCheckJob.schedule(context)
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
