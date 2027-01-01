package com.moora.pos

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class PrinterException(message: String) : Exception(message)

/** Printer thermal Bluetooth klasik (SPP). Satu antrean, supaya dua struk tidak tercampur. */
@SuppressLint("MissingPermission") // Pemanggil selalu memeriksa hasPermission() lebih dulu.
class BluetoothPrinter(private val context: Context) {
  private val spp = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
  private val worker = Executors.newSingleThreadExecutor()
  private val watchdog = Executors.newSingleThreadScheduledExecutor()

  val permissions: List<String> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) listOf(Manifest.permission.BLUETOOTH_CONNECT) else emptyList()

  fun hasPermission() = permissions.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  private fun adapter(): BluetoothAdapter {
    val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
      ?: throw PrinterException("Perangkat ini tidak punya Bluetooth.")
    if (!adapter.isEnabled) throw PrinterException("Bluetooth mati. Nyalakan Bluetooth lalu coba lagi.")
    return adapter
  }

  fun paired(): JSONArray {
    val list = JSONArray()
    for (device in adapter().bondedDevices.orEmpty()) {
      list.put(JSONObject().put("name", device.name ?: "Tanpa nama").put("address", device.address))
    }
    return list
  }

  fun print(address: String, data: ByteArray, done: (Result<Unit>) -> Unit) {
    worker.execute { done(runCatching { send(address, data) }) }
  }

  private fun send(address: String, data: ByteArray) {
    if (!BluetoothAdapter.checkBluetoothAddress(address)) throw PrinterException("Alamat printer tidak valid.")
    val adapter = adapter()
    val socket = connect(adapter, address)
    try {
      val out = socket.outputStream
      // Printer kecil punya buffer terbatas; kirim bertahap agar gambar struk tidak terpotong.
      var offset = 0
      while (offset < data.size) {
        val size = minOf(512, data.size - offset)
        out.write(data, offset, size)
        offset += size
        Thread.sleep(8)
      }
      out.flush()
      // Menutup koneksi terlalu cepat membuang data yang belum dicetak.
      Thread.sleep(400L + data.size / 20)
    } catch (e: IOException) {
      throw PrinterException("Koneksi printer terputus saat mencetak. Periksa kertas dan baterai printer.")
    } finally {
      runCatching { socket.close() }
    }
  }

  /** Hanya tahap menyambung yang diulang. Data yang mulai terkirim tidak diulang agar struk tidak dobel. */
  private fun connect(adapter: BluetoothAdapter, address: String): BluetoothSocket {
    val device = adapter.getRemoteDevice(address)
    repeat(2) { attempt ->
      val socket = if (attempt == 0) device.createRfcommSocketToServiceRecord(spp)
        else device.createInsecureRfcommSocketToServiceRecord(spp)
      val timeout = watchdog.schedule({ runCatching { socket.close() } }, 10, TimeUnit.SECONDS)
      try {
        socket.connect()
        return socket
      } catch (_: IOException) {
        runCatching { socket.close() }
        Thread.sleep(300)
      } finally {
        timeout.cancel(false)
      }
    }
    throw PrinterException("Printer tidak merespons. Pastikan printer menyala dan dekat dengan perangkat.")
  }

  fun close() {
    worker.shutdown()
    watchdog.shutdown()
  }
}
