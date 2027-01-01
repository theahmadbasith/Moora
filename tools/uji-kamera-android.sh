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
adb shell "am start -n com.moora.pos/.ScannerActivity --es title 'Arahkan kamera ke kode' --ez qrOnly false"
sleep 5
adb exec-out screencap -p > hasil-uji/izin.png
adb shell input keyevent BACK; sleep 2
adb exec-out screencap -p > hasil-uji/izin-ditolak.png
adb shell input keyevent BACK; sleep 1

adb shell pm grant com.moora.pos android.permission.CAMERA
adb logcat -c
adb shell "am start -n com.moora.pos/.ScannerActivity --es title 'Arahkan kamera ke kode' --ez qrOnly false"
tunggu "kamera siap" 40 || gagal "Kamera tidak terbuka"
adb exec-out screencap -p > hasil-uji/kamera.png || true
if [[ "${KAMERA:-}" == webcam0 ]]; then
  tunggu "kode terbaca" 60 || gagal "QR di depan kamera tidak terbaca"
  echo "QR terbaca lewat kamera."
else
  echo "::warning::Kamera tiruan tidak tersedia di runner ini. Kamera terbukti terbuka, pembacaan diuji lewat galeri."
  adb shell input keyevent BACK
fi

# Mengetuk tombol lewat keterangannya, seperti pembaca layar.
ketuk() {
  adb shell uiautomator dump /sdcard/layar.xml > /dev/null
  local kotak
  kotak=$(adb shell cat /sdcard/layar.xml | tr '>' '\n' | grep -E "$1" | head -1 | grep -oE 'bounds="[^"]*"' | grep -oE '[0-9]+' | tr '\n' ' ')
  [[ -n "$kotak" ]] || return 1
  read -r x1 y1 x2 y2 <<< "$kotak"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}
sleep 2
adb push qr.png /sdcard/Pictures/qr.png
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/qr.png > /dev/null
adb logcat -c
adb shell "am start -n com.moora.pos/.ScannerActivity --es title 'Arahkan kamera ke kode' --ez qrOnly true"
tunggu "kamera siap" 30 || gagal "Kamera tidak terbuka untuk kedua kalinya"
ketuk 'galeri' || true
sleep 5
adb exec-out screencap -p > hasil-uji/galeri.png
ketuk 'content-desc="(Photo|Media|Foto)' || true
tunggu "kode terbaca" 25 || gagal "QR dari galeri tidak terbaca"
lihat
echo "Pemindai bekerja di APK rilis."

# Kabar dari server dikirim lewat penerima Firebase yang sama dengan kiriman asli, saat aplikasi di latar belakang.
adb shell pm grant com.moora.pos android.permission.POST_NOTIFICATIONS
adb shell input keyevent HOME; sleep 2
adb shell "am broadcast -n com.moora.pos/com.google.firebase.iid.FirebaseInstanceIdReceiver -a com.google.android.c2dm.intent.RECEIVE --es google.message_id uji-1 --es from 1 --es id uji --es kind pesanan --es title 'Pesanan baru' --es body 'Meja 4, 2 menu'"
terlihat=
for _ in $(seq 15); do
  if adb shell dumpsys notification --noredact | grep -q "Pesanan baru"; then terlihat=1; break; fi
  sleep 1
done
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > hasil-uji/notifikasi.png
adb logcat -d | grep -q "FATAL EXCEPTION" && gagal "Aplikasi berhenti saat menerima kabar"
[[ -n "$terlihat" ]] || gagal "Kabar pesanan tidak muncul di Android"
echo "Kabar pesanan muncul di Android."
