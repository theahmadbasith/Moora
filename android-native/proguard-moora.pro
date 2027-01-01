# Metode yang dipanggil dari JavaScript tidak terlihat oleh R8.
-keepclassmembers class com.moora.pos.MooraBridge { @android.webkit.JavascriptInterface <methods>; }

# ML Kit dan Firebase membuat pendaftar komponen lewat nama di AndroidManifest. Tanpa aturan ini R8 membuang
# constructor kosongnya, lalu pemindai berhenti setiap kali dibuka.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.mlkit.vision.barcode.** { *; }
-keep class com.google.mlkit.common.** { *; }
-keep class com.google.android.libraries.barhopper.** { *; }
-keep class androidx.camera.camera2.Camera2Config$DefaultProvider { <init>(); }
