package com.moora.pos

import android.app.Activity
import android.content.Context
import android.os.Build

/** Warna tema toko untuk layar pembuka, disimpan di perangkat supaya tampil sebelum halaman dan internet siap. */
object SplashTheme {
  private const val FILE = "moora_splash"
  private const val KEY = "hue"
  private const val FIRST = "217"

  private class Look(val color: Int, val style: Int)

  /** Kuncinya sama dengan `hue` di src/domain/theme.ts. */
  private val LOOKS = mapOf(
    "217" to Look(R.color.moora_splash_217, R.style.Theme_Moora_Launch_H217),
    "25" to Look(R.color.moora_splash_25, R.style.Theme_Moora_Launch_H25),
    "142" to Look(R.color.moora_splash_142, R.style.Theme_Moora_Launch_H142),
    "262" to Look(R.color.moora_splash_262, R.style.Theme_Moora_Launch_H262),
    "0" to Look(R.color.moora_splash_0, R.style.Theme_Moora_Launch_H0),
    "330" to Look(R.color.moora_splash_330, R.style.Theme_Moora_Launch_H330),
    "172" to Look(R.color.moora_splash_172, R.style.Theme_Moora_Launch_H172),
    "45" to Look(R.color.moora_splash_45, R.style.Theme_Moora_Launch_H45),
  )

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
  private fun look(context: Context) = LOOKS[prefs(context).getString(KEY, FIRST)] ?: LOOKS.getValue(FIRST)

  fun color(context: Context): Int = look(context).color

  fun save(activity: Activity, hue: String) {
    if (hue !in LOOKS || hue == prefs(activity).getString(KEY, null)) return
    prefs(activity).edit().putString(KEY, hue).apply()
    apply(activity)
  }

  /** Android 12 ke atas mengingat tema ini, jadi splash sistem pada pembukaan berikutnya sudah berwarna sama. */
  fun apply(activity: Activity) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) activity.splashScreen.setSplashScreenTheme(look(activity).style)
  }
}
