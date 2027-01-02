package com.moora.pos

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal

class LocationException(message: String) : Exception(message)

/** Membaca posisi sekali, tanpa Google Play Services. Jaringan dan GPS dicoba bersamaan, lalu diambil yang paling teliti. */
@SuppressLint("MissingPermission") // Pemanggil selalu memeriksa hasPermission() lebih dulu.
class LocationReader(private val context: Context) {
  companion object {
    /** Posisi buatan aplikasi pengubah lokasi. Dipakai untuk menolak absen dari tempat lain. */
    @Suppress("DEPRECATION")
    fun isMock(at: Location): Boolean = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) at.isMock else at.isFromMockProvider

    private const val LIMIT_MS = 20_000L
    /** Setelah posisi pertama, tunggu sebentar kalau-kalau GPS memberi yang lebih teliti. */
    private const val SETTLE_MS = 8_000L
    private const val FRESH_MS = 60_000L
    /** GPS yang baru menyala butuh beberapa detik untuk mencapai ketelitian ini. */
    private const val GOOD_METERS = 10f
    private const val WATCH_MS = 1_000L
    /** Posisi jaringan yang kasar diabaikan selama GPS baru saja memberi posisi yang teliti. */
    private const val PREFER_MS = 8_000L
  }

  private val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
  private val main = Handler(Looper.getMainLooper())

  val permissions = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

  /** Lokasi perkiraan saja sudah cukup; pengguna tetap bisa menggeser penandanya. */
  fun hasPermission() = permissions.any { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  private fun providers(): List<String> {
    val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    return listOfNotNull(
      LocationManager.FUSED_PROVIDER.takeIf { Build.VERSION.SDK_INT >= Build.VERSION_CODES.S },
      LocationManager.NETWORK_PROVIDER,
      LocationManager.GPS_PROVIDER.takeIf { fine },
    ).filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
  }

  fun read(done: (Result<Location>) -> Unit) {
    if (!LocationManagerCompat.isLocationEnabled(manager)) return done(Result.failure(LocationException("Lokasi perangkat mati. Nyalakan GPS lalu coba lagi.")))
    val sources = providers()
    if (sources.isEmpty()) return done(Result.failure(LocationException("Perangkat ini tidak punya layanan lokasi.")))
    val recent = sources.mapNotNull { manager.getLastKnownLocation(it) }
      .filter { System.currentTimeMillis() - it.time < FRESH_MS && it.accuracy <= GOOD_METERS }.minByOrNull { it.accuracy }
    if (recent != null) return done(Result.success(recent))

    val cancel = CancellationSignal()
    var best: Location? = null
    var waiting = sources.size
    var finished = false
    fun finish() {
      if (finished) return
      finished = true
      cancel.cancel()
      done(best?.let { Result.success(it) } ?: Result.failure(LocationException("Lokasi belum ditemukan. Coba di dekat jendela, atau ketuk peta.")))
    }
    main.postDelayed({ finish() }, LIMIT_MS)
    for (source in sources) {
      LocationManagerCompat.getCurrentLocation(manager, source, cancel, ContextCompat.getMainExecutor(context)) { location ->
        waiting--
        if (location != null && (best == null || location.accuracy < best!!.accuracy)) best = location
        if (waiting == 0 || (best?.accuracy ?: Float.MAX_VALUE) <= GOOD_METERS) finish()
        else if (best != null) main.postDelayed({ finish() }, SETTLE_MS)
      }
    }
  }

  private var listener: LocationListener? = null

  fun watch(each: (Location) -> Unit) {
    stop()
    if (!LocationManagerCompat.isLocationEnabled(manager)) throw LocationException("Lokasi perangkat mati. Nyalakan GPS lalu coba lagi.")
    val sources = providers()
    if (sources.isEmpty()) throw LocationException("Perangkat ini tidak punya layanan lokasi.")
    var best: Location? = null
    val next = object : LocationListener {
      override fun onLocationChanged(location: Location) {
        val last = best
        val worse = last != null && location.accuracy > last.accuracy * 2 && location.time - last.time < PREFER_MS
        if (worse) return
        best = location
        each(location)
      }
      // Wajib ada untuk Android 10 ke bawah; tanpa ini aplikasi berhenti saat GPS dimatikan.
      override fun onProviderEnabled(provider: String) = Unit
      override fun onProviderDisabled(provider: String) = Unit
      @Deprecated("Dipanggil hanya oleh Android lama")
      override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }
    listener = next
    sources.forEach { manager.requestLocationUpdates(it, WATCH_MS, 0f, next, Looper.getMainLooper()) }
  }

  fun stop() {
    listener?.let(manager::removeUpdates)
    listener = null
  }
}
