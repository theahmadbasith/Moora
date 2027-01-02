package com.moora.pos

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.lang.ref.WeakReference

class MainActivity : TauriActivity() {
  companion object {
    /** Splash tetap dilepas walau halaman gagal dimuat, agar pesan kesalahannya terlihat. */
    private const val SPLASH_LIMIT_MS = 8_000L
    /** Tulisannya tetap muncul walau halaman lambat memberi kabar. */
    private const val SPLASH_PLAY_MS = 1_500L

    /** Aplikasi sedang dilihat pengguna, jadi kabar dari server tidak perlu muncul dua kali. */
    @Volatile var visible = false
      private set
    private var current: WeakReference<MainActivity>? = null

    /** Hasil pemasangan pembaruan dari UpdateReceiver. */
    fun updateStatus(status: String) {
      current?.get()?.let { activity -> activity.runOnUiThread { activity.tell("window.__mooraUpdate&&window.__mooraUpdate({status:'$status'})") } }
    }

    fun tokenChanged() {
      current?.get()?.let { activity -> activity.runOnUiThread { activity.tell("window.__mooraPush&&window.__mooraPush()") } }
    }
  }

  /** Halaman tujuan dari notifikasi yang ditekan sebelum aplikasinya siap. */
  @Volatile private var launchUrl: String? = null

  private var onPermissions: ((Boolean) -> Unit)? = null
  private var onScan: ((ActivityResult) -> Unit)? = null
  private lateinit var bridge: MooraBridge
  private var webView: WebView? = null

  private var splash: SplashView? = null
  private var darkBars = false

  /** Jarak aman dalam dp (sama dengan px CSS). Dibaca juga dari thread JavaScript. */
  @Volatile var insets: String = """{"top":0,"bottom":0,"left":0,"right":0}"""
    private set

  private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
    onPermissions?.invoke(result.values.all { it })
    onPermissions = null
  }
  private val scanLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
    onScan?.invoke(result)
    onScan = null
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.Theme_Moora)
    // Tanpa ini Android memudarkan ikonnya sendiri, sehingga logo terlihat berkedip sebelum SplashView tampak.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) splashScreen.setOnExitAnimationListener { it.remove() }
    val transparent = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
    enableEdgeToEdge(transparent, transparent)
    super.onCreate(savedInstanceState)
    openSplash()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    setSystemBars(night)
    current = WeakReference(this)
    MooraNotifier.createChannels(this)
    UpdateCheckJob.schedule(this)
    if (savedInstanceState == null) launchUrl = intent?.getStringExtra(MooraNotifier.EXTRA_URL)
    watchInsets(findViewById(android.R.id.content))
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = goBack()
    })
  }

  // Dipanggil sebelum halaman dimuat, jadi window.MooraNative selalu siap saat aplikasi mulai.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    this.webView = webView
    webView.overScrollMode = View.OVER_SCROLL_NEVER
    webView.setBackgroundColor(Color.TRANSPARENT)
    // Ukuran huruf sistem yang besar merusak tata letak struk dan kasir; zoom teks dibatasi.
    webView.settings.textZoom = webView.settings.textZoom.coerceAtMost(115)
    bridge = MooraBridge(this, webView)
    webView.addJavascriptInterface(bridge, "MooraNative")
  }

  override fun onStart() {
    super.onStart()
    visible = true
  }

  override fun onStop() {
    visible = false
    super.onStop()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    val url = intent.getStringExtra(MooraNotifier.EXTRA_URL) ?: return
    intent.removeExtra(MooraNotifier.EXTRA_URL)
    tell("window.__mooraOpen&&window.__mooraOpen(${JSONObject.quote(url)})")
  }

  /** Dipanggil halaman sekali saat siap; setelah itu tujuan dikirim lewat __mooraOpen. */
  fun takeLaunchUrl(): String? = launchUrl.also { launchUrl = null }

  private fun tell(script: String) { webView?.evaluateJavascript(script, null) }

  override fun onDestroy() {
    if (::bridge.isInitialized) bridge.close()
    webView = null
    super.onDestroy()
  }

  /** Halaman digambar di belakang status bar dan navbar; keyboard mengecilkan halaman, bukan menutupinya. */
  private fun watchInsets(root: View) = ViewCompat.setOnApplyWindowInsetsListener(root) { view, all ->
    val bars = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
    val keyboard = all.getInsets(WindowInsetsCompat.Type.ime()).bottom
    view.setPadding(0, 0, 0, keyboard)
    val density = resources.displayMetrics.density
    fun dp(px: Int) = Math.round(px / density)
    insets = JSONObject()
      .put("top", dp(bars.top)).put("bottom", if (keyboard > 0) 0 else dp(bars.bottom))
      .put("left", dp(bars.left)).put("right", dp(bars.right)).toString()
    webView?.evaluateJavascript("window.__mooraInsets&&window.__mooraInsets($insets)", null)
    WindowInsetsCompat.CONSUMED
  }

  /** Halaman memutuskan apa yang ditutup. Bila tidak ada, aplikasi turun ke latar tanpa kehilangan isi keranjang. */
  private fun goBack() {
    val page = webView ?: return finish()
    page.evaluateJavascript("!!(window.__mooraBack&&window.__mooraBack())") { handled ->
      if (handled != "true") moveTaskToBack(true)
    }
  }

  private fun openSplash() {
    SplashTheme.apply(this)
    val cover = SplashView(this, getColor(SplashTheme.color(this)))
    splash = cover
    (window.decorView as ViewGroup).addView(cover, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    cover.postDelayed({ cover.play() }, SPLASH_PLAY_MS)
    cover.postDelayed({ closeSplash() }, SPLASH_LIMIT_MS)
  }

  /** Halaman mulai termuat. Animasinya ditunda sampai sini karena menyiapkan WebView membuat gerakannya patah. */
  fun playSplash() = runOnUiThread { splash?.play() }

  /**
   * Halaman siap. JavaScript selesai lebih dulu daripada gambarnya, jadi layar pembuka menunggu WebView benar-benar
   * menggambar halamannya. Tanpa itu terlihat layar kosong sesaat di perangkat yang lambat.
   */
  fun hideSplash() = runOnUiThread {
    val page = webView ?: return@runOnUiThread closeSplash()
    page.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
      override fun onComplete(requestId: Long) {
        page.postOnAnimation { page.postOnAnimation { closeSplash() } }
      }
    })
  }

  private fun closeSplash() {
    splash?.close {
      splash = null
      setSystemBars(darkBars)
    }
  }

  fun setSystemBars(dark: Boolean) {
    darkBars = dark
    // Warna ini terlihat sesaat ketika keyboard dibuka atau layar diputar.
    window.decorView.setBackgroundColor(Color.parseColor(if (dark) "#0B1424" else "#F6FAFF"))
    WindowCompat.getInsetsController(window, window.decorView).apply {
      // Layar pembuka selalu berwarna, jadi ikon bilah sistem tetap putih sampai ditutup.
      isAppearanceLightStatusBars = !dark && splash == null
      isAppearanceLightNavigationBars = !dark && splash == null
    }
  }

  fun requestPermissions(permissions: List<String>, done: (Boolean) -> Unit) = runOnUiThread {
    onPermissions?.invoke(false)
    onPermissions = done
    permissionLauncher.launch(permissions.toTypedArray())
  }

  fun startScan(title: String, qrOnly: Boolean, done: (ActivityResult) -> Unit) = runOnUiThread {
    onScan = done
    scanLauncher.launch(ScannerActivity.intent(this, title, qrOnly))
  }
}
