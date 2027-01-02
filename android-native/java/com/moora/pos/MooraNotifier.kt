package com.moora.pos

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Notifikasi sistem Moora: satu saluran per jenis, supaya pengguna bisa mengatur suaranya sendiri-sendiri. */
object MooraNotifier {
  const val EXTRA_URL = "moora.url"
  private const val GROUP = "moora.kabar"

  private class Channel(val id: String, val name: String, val note: String)

  // Akhiran versi dinaikkan bila suara bawaannya berubah, karena saluran yang sudah dibuat tidak bisa diubah aplikasi.
  private val channels = mapOf(
    "pesanan" to Channel("moora.pesanan.1", "Pesanan", "Pesanan web baru dan pesanan yang siap diantar"),
    "dapur" to Channel("moora.dapur.1", "Dapur", "Pesanan yang harus dikerjakan dapur"),
    "pelayan" to Channel("moora.pelayan.1", "Panggilan pelayan", "Pelanggan memanggil pelayan dari mejanya"),
    "pembaruan" to Channel("moora.pembaruan.1", "Pembaruan aplikasi", "Versi baru Moora POS yang siap dipasang"),
    "sistem" to Channel("moora.sistem.1", "Kabar aplikasi", "Stok menipis dan kabar lain"),
  )

  fun createChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java)
    val sound = Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/raw/ding")
    val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    manager.createNotificationChannels(channels.values.map { channel ->
      val urgent = channel.id != channels.getValue("sistem").id
      NotificationChannel(channel.id, channel.name, if (urgent) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = channel.note
        setSound(sound, attributes)
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 300, 150, 300)
        enableLights(true)
        lightColor = Color.rgb(11, 111, 216)
      }
    })
  }

  fun allowed(context: Context): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled() &&
    (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

  fun show(context: Context, title: String, body: String, url: String, tag: String, kind: String): Boolean {
    if (title.isBlank() || !allowed(context)) return false
    createChannels(context)
    val open = Intent(context, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      .putExtra(EXTRA_URL, url)
    // Kode permintaan berbeda per penanda supaya dua notifikasi tidak memakai tujuan yang sama.
    val pending = PendingIntent.getActivity(context, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val channel = channels[kind] ?: channels.getValue("sistem")
    val notification = NotificationCompat.Builder(context, channel.id)
      .setSmallIcon(R.drawable.ic_kabar)
      .setColor(Color.rgb(11, 111, 216))
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setContentIntent(pending)
      .setAutoCancel(true)
      .setGroup(GROUP)
      .setCategory(if (kind == "sistem") NotificationCompat.CATEGORY_STATUS else NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(if (kind == "sistem") NotificationCompat.PRIORITY_DEFAULT else NotificationCompat.PRIORITY_HIGH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .build()
    return try {
      NotificationManagerCompat.from(context).notify(tag, 1, notification)
      true
    } catch (e: SecurityException) {
      false
    }
  }

  fun clear(context: Context) = NotificationManagerCompat.from(context).cancelAll()

  fun settingsIntent(context: Context): Intent =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
}
