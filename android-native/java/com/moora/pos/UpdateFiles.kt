package com.moora.pos

import android.content.Context
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Unduhan APK rilis resmi. Dipakai tombol Pasang dan pemeriksaan di latar, jadi berkas yang sama tidak diunduh dua kali. */
object UpdateFiles {
  const val TRUSTED = "https://github.com/theahmadbasith/Moora/releases/download/"
  val FINGERPRINT = Regex("[0-9a-f]{64}")
  private const val TIMEOUT_MS = 30_000
  private const val MAX_BYTES = 300L * 1024 * 1024
  private val lock = Any()

  /** Layar yang sedang menampilkan kemajuan. Kosong saat diunduh di latar. */
  @Volatile var watcher: ((Int) -> Unit)? = null

  private fun tell(percent: Int) { watcher?.invoke(percent) }
  private fun folder(context: Context) = File(context.cacheDir, "updates")

  /** Dipanggil setelah versi baru terpasang, supaya berkasnya tidak memenuhi penyimpanan. */
  fun clear(context: Context) { folder(context).deleteRecursively() }

  /** Berkas yang sudah cocok dengan sidik jarinya. Unduhan kedua menunggu yang pertama lalu memakai hasilnya. */
  fun get(context: Context, url: String, sha256: String): File = synchronized(lock) {
    if (!url.startsWith(TRUSTED)) throw SecurityException("Alamat pembaruan tidak dikenal.")
    if (!FINGERPRINT.matches(sha256)) throw SecurityException("Sidik jari pembaruan tidak ada.")
    download(folder(context).apply { mkdirs() }, url, sha256)
  }

  private fun download(dir: File, url: String, sha256: String): File {
    val file = File(dir, "$sha256.apk")
    // Unduhan yang sudah selesai dipakai lagi bila pemasangannya sempat dibatalkan.
    if (file.exists() && hash(file) == sha256) { tell(100); return file }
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
            if (percent != shown) { shown = percent; tell(percent) }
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
}
