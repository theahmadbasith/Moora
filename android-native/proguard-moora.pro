# Metode yang dipanggil dari JavaScript tidak terlihat oleh R8.
-keepclassmembers class com.moora.pos.MooraBridge { @android.webkit.JavascriptInterface <methods>; }
