package com.moora.pos

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Menerima kabar dari server self order. Tetap bekerja saat aplikasi sudah ditutup. */
class MooraMessagingService : FirebaseMessagingService() {
  override fun onMessageReceived(message: RemoteMessage) {
    // Layar yang sedang terbuka sudah mendengar pesanan langsung dari database.
    if (MainActivity.visible) return
    val data = message.data
    val shown = MooraNotifier.show(
      this, data["title"].orEmpty(), data["body"].orEmpty(), data["url"] ?: "/admin",
      data["tag"] ?: message.messageId ?: "kabar", data["kind"] ?: "sistem",
    )
    Log.i("MooraKabar", if (shown) "kabar ditampilkan" else "kabar tidak ditampilkan, izin notifikasi mati")
  }

  // Token baru didaftarkan halaman saat aplikasi dibuka; lihat src/lib/push.ts.
  override fun onNewToken(token: String) = MainActivity.tokenChanged()
}
