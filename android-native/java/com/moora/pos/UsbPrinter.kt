package com.moora.pos

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/** Printer thermal USB yang dicolok lewat kabel OTG. Data ESC/POS dikirim langsung, tanpa dialog cetak. */
class UsbPrinter(private val context: Context) {
  private val manager = context.getSystemService(Context.USB_SERVICE) as UsbManager
  private val worker = Executors.newSingleThreadExecutor()
  private val action = "${context.packageName}.USB_PERMISSION"

  /** Nomor perangkat berubah tiap dicolok, jadi printer dikenali dari pembuat dan tipenya. */
  private fun key(device: UsbDevice) = "%04x:%04x".format(device.vendorId, device.productId)

  private fun output(device: UsbDevice): Pair<UsbInterface, UsbEndpoint>? {
    val all = (0 until device.interfaceCount).map(device::getInterface)
    // Sebagian printer murah mengaku sebagai perangkat khusus, bukan kelas printer.
    for (group in listOf(all.filter { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER }, all.filter { it.interfaceClass == UsbConstants.USB_CLASS_VENDOR_SPEC })) {
      for (face in group) for (i in 0 until face.endpointCount) {
        val end = face.getEndpoint(i)
        if (end.type == UsbConstants.USB_ENDPOINT_XFER_BULK && end.direction == UsbConstants.USB_DIR_OUT) return face to end
      }
    }
    return null
  }

  fun list(): JSONArray {
    val list = JSONArray()
    for (device in manager.deviceList.values) if (output(device) != null) {
      val name = listOfNotNull(device.manufacturerName, device.productName).joinToString(" ").trim().ifBlank { "Printer USB" }
      list.put(JSONObject().put("name", name).put("address", key(device)))
    }
    return list
  }

  fun print(address: String, data: ByteArray, done: (Result<Unit>) -> Unit) {
    val device = manager.deviceList.values.firstOrNull { key(it) == address && output(it) != null }
      ?: return done(Result.failure(PrinterException("Printer USB tidak ditemukan. Periksa kabelnya.")))
    val send = { worker.execute { done(runCatching { send(device, data) }) } }
    if (manager.hasPermission(device)) return send()
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        runCatching { context.unregisterReceiver(this) }
        if (manager.hasPermission(device)) send() else done(Result.failure(PrinterException("Izin memakai printer USB ditolak.")))
      }
    }
    ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    // Android mengisi hasil izinnya ke intent ini, jadi intent harus bisa diubah.
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    manager.requestPermission(device, PendingIntent.getBroadcast(context, 0, Intent(action).setPackage(context.packageName), flags))
  }

  private fun send(device: UsbDevice, data: ByteArray) {
    val (face, end) = output(device) ?: throw PrinterException("Printer USB ini tidak didukung.")
    val link = manager.openDevice(device) ?: throw PrinterException("Printer USB tidak bisa dibuka. Cabut lalu colok lagi.")
    try {
      if (!link.claimInterface(face, true)) throw PrinterException("Printer USB sedang dipakai aplikasi lain.")
      var offset = 0
      while (offset < data.size) {
        val sent = link.bulkTransfer(end, data, offset, minOf(4096, data.size - offset), 10_000)
        if (sent <= 0) throw PrinterException("Printer berhenti menerima data. Periksa kertas dan tutup printer.")
        offset += sent
      }
      link.releaseInterface(face)
    } finally {
      link.close()
    }
  }

  fun close() = worker.shutdown()
}
