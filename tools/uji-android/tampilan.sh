#!/usr/bin/env bash
# Splash tidak berkedip dan berwarna tema, serta widget terisi di semua ukuran. Dijalankan di emulator GitHub Actions.
set -euo pipefail
apk="$1"
mkdir -p hasil-uji/widget
gagal() { echo "::error::$1"; adb logcat -d | grep -E "WidgetLab|FATAL EXCEPTION|AndroidRuntime" | tail -40 || true; exit 1; }

adb root; adb wait-for-device
adb install -r "$apk"
# Runner mematikan animasi, padahal gerakan layar pembuka ikut diperiksa.
for skala in animator_duration_scale transition_animation_scale window_animation_scale; do adb shell settings put global "$skala" 1; done
adb shell cmd package compile -m speed -f com.moora.pos > /dev/null || true

rekam() { # nama warna
  adb shell am force-stop com.moora.pos
  adb shell input keyevent HOME; sleep 3
  adb shell screenrecord --time-limit 14 --bit-rate 12000000 /sdcard/splash.mp4 &
  local perekam=$!
  sleep 2
  adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.moora.pos/.MainActivity
  wait "$perekam"; sleep 1
  adb pull /sdcard/splash.mp4 "hasil-uji/splash-$1.mp4" > /dev/null
  rm -rf "frame-$1"; mkdir "frame-$1"
  ffmpeg -loglevel error -i "hasil-uji/splash-$1.mp4" -vsync passthrough -vf scale=360:-1 "frame-$1/%04d.png"
  tar czf "hasil-uji/frame-$1.tgz" "frame-$1"
  python3 tools/uji-android/periksa-splash.py "frame-$1" "$2" || gagal "Splash $1 tidak stabil"
}

# Pembukaan pertama menyiapkan data WebView; yang diperiksa pembukaan sehari-hari.
adb shell am start -n com.moora.pos/.MainActivity; sleep 20
rekam biru 2355b8

# Tema toko diganti ke oranye. Pembukaan pertama menyimpan temanya ke sistem, berikutnya harus oranye sejak frame pertama.
adb shell am force-stop com.moora.pos
adb shell "mkdir -p /data/data/com.moora.pos/shared_prefs && echo '<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\" ?><map><string name=\"hue\">25</string></map>' > /data/data/com.moora.pos/shared_prefs/moora_splash.xml && chown -R \$(stat -c %u:%g /data/data/com.moora.pos) /data/data/com.moora.pos/shared_prefs && restorecon -R /data/data/com.moora.pos/shared_prefs"
adb shell am start -n com.moora.pos/.MainActivity; sleep 12
rekam oranye c74c0a

adb shell appwidget grantbind --package com.moora.pos --user 0
lab() { # nama isi jual
  adb logcat -c
  adb shell "am start -W -n com.moora.pos/.WidgetLab --es nama '$1' ${2:+--es isi '$2'} ${3:+--es jual '$3'}" > /dev/null
  for _ in $(seq 60); do
    adb logcat -d | grep -q "FATAL EXCEPTION" && gagal "Widget $1 gagal digambar"
    adb logcat -d | grep -q "selesai $1" && return 0
    sleep 1
  done
  gagal "Widget $1 tidak selesai digambar"
}
adb shell am force-stop com.moora.pos
adb shell rm -f /data/data/com.moora.pos/shared_prefs/moora_widget.xml
lab bawaan
hari=$(TZ=Asia/Jakarta date +%F)
warna='"colors":{"background":"#7a2f08","chip":"#a8440f","icon":"#ffffff","text":"#ffffff","soft":"#f7ebe5"}'
lab oranye "{\"showSales\":true,$warna}" "{\"title\":\"Penjualan Moora Coffee Pusat\",\"total\":\"Rp 12.345.000\",\"note\":\"148 transaksi lunas\",\"updated\":\"Diperbarui pukul 14.30\",\"day\":\"$hari\",\"count\":\"148\",\"average\":\"Rp 83.412\"}"
lab kemarin "{\"showSales\":true,$warna}" "{\"title\":\"Penjualan hari ini\",\"total\":\"Rp 99.000\",\"note\":\"9 transaksi lunas\",\"updated\":\"Diperbarui pukul 20.00\",\"day\":\"2020-01-01\",\"count\":\"9\",\"average\":\"Rp 11.000\"}"
adb pull /sdcard/Android/data/com.moora.pos/files/. hasil-uji/widget/ > /dev/null
ls hasil-uji/widget | wc -l
adb shell rm -f /data/data/com.moora.pos/shared_prefs/moora_widget.xml
