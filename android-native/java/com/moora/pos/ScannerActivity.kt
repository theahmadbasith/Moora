package com.moora.pos

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors

/** Pemindai QR, QRIS, dan barcode memakai kamera native. Bekerja tanpa internet. */
class ScannerActivity : ComponentActivity() {
  companion object {
    const val RESULT = "value"
    const val ERROR = "error"
    private const val TITLE = "title"
    private const val QR_ONLY = "qrOnly"
    fun intent(context: Context, title: String, qrOnly: Boolean): Intent =
      Intent(context, ScannerActivity::class.java).putExtra(TITLE, title).putExtra(QR_ONLY, qrOnly)
  }

  private val analysisThread = Executors.newSingleThreadExecutor()
  private lateinit var scanner: BarcodeScanner
  private lateinit var preview: PreviewView
  private var finished = false

  private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
    if (granted) startCamera() else fail("Izin kamera ditolak. Aktifkan lewat Pengaturan aplikasi.")
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val dark = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(dark, dark)
    super.onCreate(savedInstanceState)
    val options = BarcodeScannerOptions.Builder()
    if (intent.getBooleanExtra(QR_ONLY, false)) options.setBarcodeFormats(Barcode.FORMAT_QR_CODE)
    else options.setBarcodeFormats(
      Barcode.FORMAT_QR_CODE, Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A,
      Barcode.FORMAT_UPC_E, Barcode.FORMAT_CODE_128, Barcode.FORMAT_CODE_39, Barcode.FORMAT_ITF,
    )
    scanner = BarcodeScanning.getClient(options.build())
    setContentView(layout())
    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera()
    else permission.launch(Manifest.permission.CAMERA)
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private fun layout(): FrameLayout {
    preview = PreviewView(this)
    val frame = android.view.View(this).apply {
      background = GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setStroke(dp(3), Color.WHITE) }
    }
    val title = TextView(this).apply {
      text = intent.getStringExtra(TITLE); setTextColor(Color.WHITE); textSize = 18f; gravity = Gravity.CENTER
      setShadowLayer(8f, 0f, 1f, Color.BLACK)
    }
    val cancel = Button(this).apply { text = "Batal"; setOnClickListener { finish() } }
    val titleAt = FrameLayout.LayoutParams(-1, -2, Gravity.TOP)
    val cancelAt = FrameLayout.LayoutParams(dp(160), dp(52), Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL)
    return FrameLayout(this).apply {
      setBackgroundColor(Color.BLACK)
      addView(preview)
      addView(frame, FrameLayout.LayoutParams(dp(260), dp(260), Gravity.CENTER))
      addView(title, titleAt)
      addView(cancel, cancelAt)
      // Kamera memenuhi layar; judul dan tombol menjauhi status bar dan navbar.
      ViewCompat.setOnApplyWindowInsetsListener(this) { view, all ->
        val bars = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        titleAt.topMargin = bars.top + dp(40)
        cancelAt.bottomMargin = bars.bottom + dp(32)
        view.requestLayout()
        WindowInsetsCompat.CONSUMED
      }
    }
  }

  private fun startCamera() {
    val future = ProcessCameraProvider.getInstance(this)
    future.addListener({
      try {
        val provider = future.get()
        val view = Preview.Builder().build().also { it.setSurfaceProvider(preview.surfaceProvider) }
        val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        analysis.setAnalyzer(analysisThread, ::analyze)
        val camera = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA
          else CameraSelector.DEFAULT_FRONT_CAMERA
        provider.unbindAll()
        provider.bindToLifecycle(this, camera, view, analysis)
      } catch (e: Exception) {
        fail("Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera.")
      }
    }, ContextCompat.getMainExecutor(this))
  }

  @OptIn(ExperimentalGetImage::class)
  private fun analyze(proxy: ImageProxy) {
    val image = proxy.image
    if (image == null || finished) { proxy.close(); return }
    scanner.process(InputImage.fromMediaImage(image, proxy.imageInfo.rotationDegrees))
      .addOnSuccessListener { codes -> codes.firstNotNullOfOrNull { it.rawValue }?.let(::succeed) }
      .addOnCompleteListener { proxy.close() }
  }

  private fun succeed(value: String) {
    if (finished) return
    finished = true
    setResult(Activity.RESULT_OK, Intent().putExtra(RESULT, value))
    finish()
  }

  private fun fail(message: String) {
    if (finished) return
    finished = true
    setResult(Activity.RESULT_CANCELED, Intent().putExtra(ERROR, message))
    finish()
  }

  override fun onDestroy() {
    super.onDestroy()
    analysisThread.shutdown()
    if (::scanner.isInitialized) scanner.close()
  }
}
