package com.moora.pos

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.util.Size
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.TorchState
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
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
    private const val TAG = "MooraScan"
    /** Barcode batang tanpa angka pemeriksa harus terbaca sama dua kali, supaya salah baca tidak masuk keranjang. */
    private val NEEDS_TWICE = setOf(Barcode.FORMAT_CODE_39, Barcode.FORMAT_ITF)

    fun intent(context: Context, title: String, qrOnly: Boolean): Intent =
      Intent(context, ScannerActivity::class.java).putExtra(TITLE, title).putExtra(QR_ONLY, qrOnly)
  }

  private val analysisThread = Executors.newSingleThreadExecutor()
  private var scanner: BarcodeScanner? = null
  private var provider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  private var front = false
  private var finished = false
  private var lastValue: String? = null
  private val qrOnly by lazy { intent.getBooleanExtra(QR_ONLY, false) }

  private lateinit var preview: PreviewView
  private lateinit var hint: TextView
  private lateinit var notice: LinearLayout
  private lateinit var noticeText: TextView
  private lateinit var torch: ImageView
  private lateinit var flip: ImageView

  private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
    if (granted) startCamera() else showNotice("Kamera belum diizinkan. Izinkan kamera untuk Moora POS di Pengaturan, atau ambil kode dari galeri.")
  }
  private val gallery = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) readImage(uri) }

  override fun onCreate(savedInstanceState: Bundle?) {
    val dark = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(dark, dark)
    super.onCreate(savedInstanceState)
    setContentView(layout())
    try {
      val formats = BarcodeScannerOptions.Builder()
      if (qrOnly) formats.setBarcodeFormats(Barcode.FORMAT_QR_CODE)
      else formats.setBarcodeFormats(
        Barcode.FORMAT_QR_CODE, Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E,
        Barcode.FORMAT_CODE_128, Barcode.FORMAT_CODE_39, Barcode.FORMAT_ITF, Barcode.FORMAT_DATA_MATRIX,
      )
      scanner = BarcodeScanning.getClient(formats.build())
    } catch (e: Exception) {
      Log.e(TAG, "pembaca kode gagal disiapkan", e)
      return fail("Pembaca kode tidak bisa disiapkan: ${e.message}")
    }
    if (hasCameraPermission()) startCamera() else permission.launch(Manifest.permission.CAMERA)
  }

  override fun onResume() {
    super.onResume()
    // Kembali dari Pengaturan setelah izin diberikan.
    if (camera == null && notice.visibility == View.VISIBLE && hasCameraPermission()) startCamera()
  }

  private fun hasCameraPermission() = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

  // ── Tampilan ───────────────────────────────────────────────────────────

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private fun rounded(color: Int, radius: Int) = RippleDrawable(
    ColorStateList.valueOf(Color.argb(60, 255, 255, 255)),
    GradientDrawable().apply { setColor(color); cornerRadius = dp(radius).toFloat() }, null,
  )

  private fun roundButton(icon: Int, label: String, onClick: () -> Unit) = ImageView(this).apply {
    setImageResource(icon)
    contentDescription = label
    scaleType = ImageView.ScaleType.CENTER
    background = rounded(Color.argb(150, 12, 24, 46), 28)
    isClickable = true
    isFocusable = true
    setOnClickListener { onClick() }
  }

  private fun textButton(label: String, filled: Boolean, onClick: () -> Unit) = TextView(this).apply {
    text = label
    textSize = 16f
    gravity = Gravity.CENTER
    setTextColor(Color.WHITE)
    setTypeface(typeface, android.graphics.Typeface.BOLD)
    background = rounded(if (filled) Color.rgb(9, 131, 252) else Color.argb(60, 255, 255, 255), 14)
    isClickable = true
    isFocusable = true
    setOnClickListener { onClick() }
  }

  private fun layout(): FrameLayout {
    preview = PreviewView(this).apply { scaleType = PreviewView.ScaleType.FILL_CENTER }
    hint = TextView(this).apply {
      text = intent.getStringExtra(TITLE)
      setTextColor(Color.WHITE)
      textSize = 17f
      gravity = Gravity.CENTER
      setPadding(dp(64), dp(12), dp(64), dp(12))
      setShadowLayer(8f, 0f, 1f, Color.BLACK)
    }
    val close = roundButton(R.drawable.ic_scan_close, "Tutup pemindai") { finish() }
    val pick = roundButton(R.drawable.ic_scan_gallery, "Ambil kode dari galeri") {
      gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
    }
    torch = roundButton(R.drawable.ic_scan_torch, "Nyalakan lampu") { toggleTorch() }.apply { visibility = View.GONE }
    flip = roundButton(R.drawable.ic_scan_flip, "Ganti kamera") { front = !front; bind() }.apply { visibility = View.GONE }
    val tools = LinearLayout(this).apply {
      gravity = Gravity.CENTER
      for (button in listOf(pick, torch, flip)) addView(button, LinearLayout.LayoutParams(dp(56), dp(56)).apply { marginStart = dp(12); marginEnd = dp(12) })
    }
    noticeText = TextView(this).apply { setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER }
    notice = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      visibility = View.GONE
      setBackgroundColor(Color.rgb(11, 20, 36))
      setPadding(dp(32), 0, dp(32), 0)
      addView(noticeText, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(20) })
      addView(textButton("Coba lagi", true) { if (hasCameraPermission()) startCamera() else permission.launch(Manifest.permission.CAMERA) }, LinearLayout.LayoutParams(dp(260), dp(52)))
      addView(textButton("Buka Pengaturan", false) {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
      }, LinearLayout.LayoutParams(dp(260), dp(52)).apply { topMargin = dp(12) })
    }
    val hintAt = FrameLayout.LayoutParams(-1, -2, Gravity.TOP)
    val closeAt = FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.START)
    val toolsAt = FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM)
    watchGestures()
    return FrameLayout(this).apply {
      setBackgroundColor(Color.BLACK)
      addView(preview)
      addView(ScanFrameView(context, qrOnly))
      addView(notice)
      addView(hint, hintAt)
      addView(close, closeAt)
      addView(tools, toolsAt)
      // Kamera memenuhi layar; judul dan tombol menjauhi status bar dan navbar.
      ViewCompat.setOnApplyWindowInsetsListener(this) { view, all ->
        val bars = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        hintAt.topMargin = bars.top + dp(12)
        closeAt.topMargin = bars.top + dp(12)
        closeAt.marginStart = bars.left + dp(12)
        toolsAt.bottomMargin = bars.bottom + dp(28)
        view.requestLayout()
        WindowInsetsCompat.CONSUMED
      }
    }
  }

  /** Cubit untuk memperbesar, ketuk untuk memfokuskan. */
  private fun watchGestures() {
    val pinch = ScaleGestureDetector(this, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(detector: ScaleGestureDetector): Boolean {
        val zoom = camera?.cameraInfo?.zoomState?.value ?: return false
        camera?.cameraControl?.setZoomRatio((zoom.zoomRatio * detector.scaleFactor).coerceIn(zoom.minZoomRatio, zoom.maxZoomRatio))
        return true
      }
    })
    preview.setOnTouchListener { view, event ->
      pinch.onTouchEvent(event)
      if (event.action == MotionEvent.ACTION_UP && !pinch.isInProgress) {
        view.performClick()
        runCatching { camera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(preview.meteringPointFactory.createPoint(event.x, event.y)).build()) }
      }
      true
    }
  }

  private fun showNotice(message: String) {
    noticeText.text = message
    notice.visibility = View.VISIBLE
    torch.visibility = View.GONE
    flip.visibility = View.GONE
  }

  // ── Kamera ─────────────────────────────────────────────────────────────

  private fun startCamera() {
    val future = ProcessCameraProvider.getInstance(this)
    future.addListener({
      if (finished || isDestroyed) return@addListener
      try {
        provider = future.get()
        bind()
      } catch (e: Exception) {
        Log.e(TAG, "kamera gagal disiapkan", e)
        showNotice("Kamera tidak bisa disiapkan. Coba lagi, atau ambil kode dari galeri.")
      }
    }, ContextCompat.getMainExecutor(this))
  }

  private fun bind() {
    val cameras = provider ?: return
    try {
      val back = cameras.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)
      val selfie = cameras.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA)
      // Sebagian tablet dan kamera USB tidak mengaku sebagai kamera depan maupun belakang.
      val choice = when {
        selfie && (front || !back) -> CameraSelector.DEFAULT_FRONT_CAMERA
        back -> CameraSelector.DEFAULT_BACK_CAMERA
        cameras.availableCameraInfos.isNotEmpty() -> cameras.availableCameraInfos.first().cameraSelector
        else -> return showNotice("Perangkat ini tidak punya kamera. Ambil kode dari galeri.")
      }
      val sharp = ResolutionSelector.Builder().setResolutionStrategy(
        ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER),
      ).build()
      val view = Preview.Builder().build().also { it.surfaceProvider = preview.surfaceProvider }
      val analysis = ImageAnalysis.Builder().setResolutionSelector(sharp)
        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
      analysis.setAnalyzer(analysisThread, ::analyze)
      cameras.unbindAll()
      camera = cameras.bindToLifecycle(this, choice, view, analysis)
      notice.visibility = View.GONE
      flip.visibility = if (back && selfie) View.VISIBLE else View.GONE
      torch.visibility = if (camera?.cameraInfo?.hasFlashUnit() == true) View.VISIBLE else View.GONE
      Log.i(TAG, "kamera siap")
    } catch (e: Exception) {
      Log.e(TAG, "kamera gagal dibuka", e)
      camera = null
      showNotice("Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.")
    }
  }

  private fun toggleTorch() {
    val active = camera ?: return
    val on = active.cameraInfo.torchState.value != TorchState.ON
    active.cameraControl.enableTorch(on)
    torch.background = rounded(if (on) Color.rgb(9, 131, 252) else Color.argb(150, 12, 24, 46), 28)
    torch.contentDescription = if (on) "Matikan lampu" else "Nyalakan lampu"
  }

  // ── Pembacaan ──────────────────────────────────────────────────────────

  @OptIn(ExperimentalGetImage::class)
  private fun analyze(proxy: ImageProxy) {
    val image = proxy.image
    val reader = scanner
    if (image == null || reader == null || finished) return proxy.close()
    try {
      reader.process(InputImage.fromMediaImage(image, proxy.imageInfo.rotationDegrees))
        .addOnSuccessListener { codes -> codes.firstOrNull { !it.rawValue.isNullOrEmpty() }?.let(::accept) }
        .addOnFailureListener { Log.w(TAG, "bingkai tidak terbaca", it) }
        .addOnCompleteListener { proxy.close() }
    } catch (e: Exception) {
      // Pembaca bisa sudah ditutup ketika bingkai terakhir datang.
      proxy.close()
    }
  }

  private fun accept(code: Barcode) {
    val value = code.rawValue ?: return
    if (code.format in NEEDS_TWICE && value != lastValue) { lastValue = value; return }
    succeed(value)
  }

  private fun readImage(uri: Uri) {
    val reader = scanner ?: return
    try {
      reader.process(InputImage.fromFilePath(this, uri))
        .addOnSuccessListener { codes ->
          val value = codes.firstNotNullOfOrNull { code -> code.rawValue?.takeIf { it.isNotEmpty() } }
          if (value != null) succeed(value) else hint.text = "Tidak ada kode pada gambar itu. Pilih gambar yang lebih jelas."
        }
        .addOnFailureListener { hint.text = "Gambar tidak bisa dibaca. Pilih gambar lain." }
    } catch (e: Exception) {
      Log.w(TAG, "gambar galeri gagal dibuka", e)
      hint.text = "Gambar tidak bisa dibuka. Pilih gambar lain."
    }
  }

  private fun succeed(value: String) {
    if (finished) return
    finished = true
    Log.i(TAG, "kode terbaca, ${value.length} karakter")
    preview.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
    runCatching {
      val tone = ToneGenerator(AudioManager.STREAM_MUSIC, 80)
      tone.startTone(ToneGenerator.TONE_PROP_BEEP, 120)
      preview.postDelayed({ tone.release() }, 200)
    }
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
    scanner?.close()
  }
}
