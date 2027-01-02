package com.moora.pos

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Mencari versi baru di GitHub walau aplikasinya ditutup, lalu memberi notifikasi. Di Wi-Fi berkasnya sekalian diunduh,
 * jadi ketukan di notifikasi langsung memasang. Sistem yang menjalankannya, sehingga tidak ada layanan yang terus hidup.
 */
class UpdateCheckJob : JobService() {
  companion object {
    /** Penanda notifikasi. Kabar "sudah diperbarui" menggantikan kabar "tersedia" karena penandanya sama. */
    const val TAG = "pembaruan"
    /** Dikenali halaman sebagai perintah membuka lalu memasang pembaruan. */
    private const val OPEN = "/admin?pembaruan=1"
    private const val API = "https://api.github.com/repos/theahmadbasith/Moora/releases/latest"
    private const val JOB_ID = 7301
    /** GitHub membatasi 60 pertanyaan per jam untuk satu alamat internet, dan satu outlet bisa punya banyak tablet. */
    private const val EVERY_MS = 3L * 60 * 60 * 1000
    private const val REMIND_MS = 24L * 60 * 60 * 1000
    private const val PREFS = "moora.pembaruan"

    fun schedule(context: Context) {
      val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
      if (scheduler.getPendingJob(JOB_ID)?.intervalMillis == EVERY_MS) return
      scheduler.schedule(
        JobInfo.Builder(JOB_ID, ComponentName(context, UpdateCheckJob::class.java))
          .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
          .setPeriodic(EVERY_MS)
          .setPersisted(true)
          .build(),
      )
    }

    /** Satu versi dikabarkan sekali, lalu diingatkan sehari sekali selama belum dipasang. */
    fun announce(context: Context, version: String, now: Long = System.currentTimeMillis()): Boolean {
      if (!isNewer(version, installed(context))) return false
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (prefs.getString("versi", "") == version && now - prefs.getLong("waktu", 0) < REMIND_MS) return false
      val shown = MooraNotifier.show(
        context, "Moora POS $version siap dipasang", "Ketuk untuk memperbarui sekarang. Data dan login tetap tersimpan.", OPEN, TAG, TAG,
      )
      // Selama izin notifikasinya mati, versinya tetap dianggap belum dikabarkan.
      if (shown) prefs.edit().putString("versi", version).putLong("waktu", now).apply()
      return shown
    }

    fun installed(context: Context): String =
      context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()

    private fun parts(version: String): List<Int>? {
      val found = Regex("v?(\\d{1,6})\\.(\\d{1,6})\\.(\\d{1,6})").matchEntire(version.trim()) ?: return null
      return found.groupValues.drop(1).map { it.toInt() }
    }

    fun isNewer(candidate: String, installed: String): Boolean {
      val next = parts(candidate) ?: return false
      val now = parts(installed) ?: return false
      for (i in next.indices) if (next[i] != now[i]) return next[i] > now[i]
      return false
    }
  }

  override fun onStartJob(params: JobParameters): Boolean {
    thread(name = "moora-cek-pembaruan") {
      runCatching(::check).onFailure { Log.w("MooraPembaruan", "pemeriksaan gagal: ${it.message}") }
      jobFinished(params, false)
    }
    return true
  }

  // Jadwal berikutnya tetap berjalan, jadi pemeriksaan yang terpotong tidak perlu diulang segera.
  override fun onStopJob(params: JobParameters): Boolean = false

  private fun check() {
    val release = latest() ?: return
    if (release.optBoolean("draft") || release.optBoolean("prerelease")) return
    val version = release.optString("tag_name").removePrefix("v")
    if (!isNewer(version, installed(this))) return
    val (url, sha256) = apkOf(release) ?: return
    val network = getSystemService(ConnectivityManager::class.java)
    if (network != null && !network.isActiveNetworkMetered) {
      runCatching { UpdateFiles.get(this, url, sha256) }.onFailure { Log.w("MooraPembaruan", "unduhan di latar gagal: ${it.message}") }
    }
    announce(this, version)
  }

  private fun latest(): JSONObject? {
    val connection = (URL(API).openConnection() as HttpURLConnection).apply {
      connectTimeout = 15_000
      readTimeout = 15_000
      setRequestProperty("Accept", "application/vnd.github+json")
      setRequestProperty("User-Agent", "MooraPOS")
    }
    return try {
      if (connection.responseCode == 200) JSONObject(connection.inputStream.bufferedReader().use { it.readText() }) else null
    } finally {
      connection.disconnect()
    }
  }

  private fun apkOf(release: JSONObject): Pair<String, String>? {
    val assets = release.optJSONArray("assets") ?: return null
    for (i in 0 until assets.length()) {
      val asset = assets.getJSONObject(i)
      val url = asset.optString("browser_download_url")
      val sha256 = asset.optString("digest").removePrefix("sha256:")
      if (asset.optString("name").endsWith(".apk") && url.startsWith(UpdateFiles.TRUSTED) && UpdateFiles.FINGERPRINT.matches(sha256)) return url to sha256
    }
    return null
  }
}
