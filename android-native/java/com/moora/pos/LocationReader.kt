package com.moora.pos

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal

class LocationException(message: String) : Exception(message)

/** Membaca posisi sekali, tanpa Google Play Services. Jaringan dan GPS dicoba bersamaan, lalu diambil yang paling teliti. */
@SuppressLint("MissingPermission") // Pemanggil selalu memeriksa hasPermission() lebih dulu.
class LocationReader(private val context: Context) {
  private companion object {
    const val LIMIT_MS = 20_000L
    /** Setelah posisi pertama, tunggu sebentar kalau-kalau GPS memberi yang lebih teliti. */
    const val SETTLE_MS = 2_500L
    const val FRESH_MS = 60_000L
    const val GOOD_METERS = 25f
  }

  private val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
  private val main = Handler(Looper.getMainLooper())

  val permissions = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

  /** Lokasi perkiraan saja sudah cukup; pengguna tetap bisa menggeser penandanya. */
  fun hasPermission() = permissions.any { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  private fun providers(): List<String> {
    val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    return listOfNotNull(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER.takeIf { fine })
      .filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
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
}
