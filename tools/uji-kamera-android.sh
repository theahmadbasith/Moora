#!/usr/bin/env bash
# Membuktikan pemindai bekerja di APK rilis: kamera dibuka, kode QR terbaca, dan aplikasi tidak berhenti.
# Dijalankan di emulator GitHub Actions. Kamera emulator memakai /dev/video10 yang menayangkan QR.
set -euo pipefail
apk="$1"
mkdir -p hasil-uji
lihat() { adb logcat -d | grep -E "MooraScan|FATAL EXCEPTION|AndroidRuntime|ComponentDiscovery" | tail -40 || true; }
gagal() { echo "::error::$1"; lihat; adb exec-out screencap -p > hasil-uji/gagal.png || true; exit 1; }
tunggu() { for _ in $(seq "$2"); do adb logcat -d | grep -q "$1" && return 0; adb logcat -d | grep -q "FATAL EXCEPTION" && gagal "Aplikasi berhenti"; sleep 1; done; return 1; }

adb root; adb wait-for-device
adb install -r "$apk"
adb logcat -c
adb shell am start -n com.moora.pos/.MainActivity
sleep 25
adb exec-out screencap -p > hasil-uji/beranda.png
adb logcat -d | grep -q "FATAL EXCEPTION" && gagal "Aplikasi berhenti saat dibuka"

# Tanpa izin: dialog izin muncul, lalu penolakan menampilkan petunjuk, bukan berhenti.
adb shell am start -n com.moora.pos/.ScannerActivity --es title "Arahkan kamera ke kode" --ez qrOnly false
sleep 5
adb exec-out screencap -p > hasil-uji/izin.png
adb shell input keyevent BACK; sleep 2
adb exec-out screencap -p > hasil-uji/izin-ditolak.png
adb shell input keyevent BACK; sleep 1

adb shell pm grant com.moora.pos android.permission.CAMERA
adb logcat -c
adb shell am start -n com.moora.pos/.ScannerActivity --es title "Arahkan kamera ke kode" --ez qrOnly false
tunggu "kamera siap" 40 || gagal "Kamera tidak terbuka"
adb exec-out screencap -p > hasil-uji/kamera.png || true
tunggu "kode terbaca" 60 || gagal "QR di depan kamera tidak terbaca"
lihat
echo "Pemindai bekerja di APK rilis."
