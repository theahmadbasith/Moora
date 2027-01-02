# Moora POS

Aplikasi kasir untuk banyak merek dan banyak outlet. Berjalan di web, Android (APK), dan Windows (EXE) dengan Tauri 2.

## Peran dan fitur

| Peran | Yang bisa dilakukan |
| --- | --- |
| Admin | Semua fitur: merek, outlet, akun, menu, harga, stok, voucher, kasir, laporan, dan pengaturan. |
| Owner | Fitur yang dicentang admin. Berlaku untuk semua outlet. |
| Kasir | Fitur yang dicentang admin, diatur terpisah untuk tiap outlet. Satu akun bisa memegang beberapa outlet. |
| Dapur | Layar dapur outletnya. Peran ini hanya muncul bila ada outlet yang menyalakan fitur dapur. |

Admin menyalakan **Dapur** dan **Self Order** per outlet di **Pengaturan > Fitur Outlet** atau **Merek & Outlet**. Fitur yang mati hilang dari menu. Self Order berisi Meja & QR, Banner, dan Pengaturan, dan melayani web di repositori [SelfMoora](https://github.com/theahmadbasith/SelfMoora).

Tiap outlet punya menu, harga, dan stok sendiri. Semua batas akses ditegakkan `firestore.rules`, bukan hanya disembunyikan di layar.

## Cara melayani

Diatur per outlet di **Merek & Outlet > Layanan**.

| Cara | Cocok untuk |
| --- | --- |
| Kasir saja | Gerobak, kios, atau outlet yang hanya memakai tablet kasir. |
| Kafe tanpa nomor meja | Meja dan kursi berpindah. Pesanan dipanggil dengan nomor antrian. Self order memakai satu QR outlet. |
| Kafe dengan nomor meja | Tiap meja punya QR sendiri. |

Pesanan dari kasir bernomor antrian seperti `A42`. Pesanan dari web diawali `W`, misalnya `W7`, dan dimulai lagi dari 1 setiap hari.

## Bahan, resep, dan target

- **Inventori > Bahan & Resep** mencatat bahan baku per outlet. Sisa bahan dihitung dari hitungan fisik terakhir, ditambah bahan masuk, dikurangi yang terbuang dan yang terpakai penjualan menurut resepnya. Kasir tidak perlu mencatat apa pun. Hitungan yang lebih tua dari 45 hari diminta diulang.
- Biaya resep bisa langsung dipakai sebagai HPP. HPP di transaksi lama tidak berubah. Tambahan bahan dari pilihan varian mengurangi sisa bahan, tetapi belum menambah HPP transaksi.
- **Inventori > Manajemen Stok > Belanja** memperkirakan barang yang perlu dibeli dan mengirim daftarnya ke supplier lewat WhatsApp.
- **Target penjualan** per outlet diatur admin di Beranda dan berlaku setiap bulan sampai diubah.

## Saat internet mati

Transaksi, shift, kas kecil, dan stok tetap tersimpan di perangkat, dan struk tetap tercetak. Semuanya terkirim sendiri setelah internet kembali. Bagian atas layar menunjukkan jumlah yang belum terkirim. Login pertama, Midtrans, dan unggah foto tetap memerlukan internet. Jangan menghapus data aplikasi selama masih ada yang belum terkirim.

## Tampilan

Bahasa (Indonesia/Inggris), mode terang, gelap, atau semi gelap, dan tata letak menu disimpan per perangkat (`src/lib/app-config.ts`). Terjemahan ada di `src/lib/i18n.ts`: menu, judul halaman, login, dashboard, dan daftar pengaturan. Isi halaman lain masih berbahasa Indonesia. Menu didaftarkan di satu tempat, `src/app/layout/nav.ts`.

## Menjalankan

```bash
npm install
npm run dev:local   # emulator Firebase + data contoh di http://127.0.0.1:8080
npm run dev         # memakai Firebase dari .env
```

Akun contoh untuk `dev:local`: `owner`, `admin`, `kasir1`, `gerobak1`, `dapur1`, kata sandi `password8`. Data ini hanya ada di emulator.

## Pemeriksaan

```bash
npm run typecheck
npm test             # logika dan format struk
npm run test:rules   # hak akses, pesanan, dan akun terhadap emulator Firebase
```

## Tanpa server

Web, APK, dan aplikasi desktop memakai kode yang sama dan terhubung langsung ke layanannya:

| Kebutuhan | Cara kerja |
| --- | --- |
| Login dan akun | Firebase Auth. Peran, outlet, dan fitur ada di `accounts/{uid}`, diperiksa `firestore.rules` di setiap permintaan. |
| Data | Firestore |
| Gambar | Cloudinary, dengan preset unggah *unsigned* |
| Midtrans | APK dan desktop memanggilnya dari Rust (`src-tauri/src/midtrans.rs`). |

Vercel hanya menyajikan versi web, ditambah satu perantara Midtrans (`api/midtrans-snap.ts`) karena Midtrans menolak panggilan langsung dari browser. APK dan desktop tetap berjalan walau Vercel mati.

Aplikasi tidak bisa mengganti kata sandi akun lain. Reset kata sandi oleh admin membuat login baru dan memutus login lamanya. Gambar lama yang diganti tetap tersimpan di Cloudinary, karena menghapusnya butuh kunci rahasia.

## Konfigurasi

Isi `.env` saat build, atau secrets GitHub Actions:

```
VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID,
VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID
VITE_CLOUDINARY_CLOUD_NAME, VITE_CLOUDINARY_UPLOAD_PRESET
VITE_MIDTRANS_CLIENT_KEY, VITE_MIDTRANS_IS_PRODUCTION
VITE_VAPID_PUBLIC_KEY, VITE_SELF_ORDER_URL
```

Kunci server Midtrans diisi admin di **Pengaturan > Metode Pembayaran**. Kunci itu disimpan di Firestore dan bisa dibaca akun yang menerima pembayaran, tidak ditanam di aplikasi. `FIREBASE_SERVICE_ACCOUNT` hanya dipakai `npm run accounts:setup` di komputer Anda.

## Memindahkan data lama

1. Firebase Console > Authentication > Get started > aktifkan **Email/Password**.
2. `npm run data:migrate` memeriksa data tanpa mengubah apa pun.
3. `npm run data:migrate -- --apply --brand="Nama Merek" --outlet="Nama Outlet" --code=KODE` menyimpan cadangan ke `.backup/`, lalu memindahkan data ke outlet pertama.
4. `npm run accounts:setup` memeriksa akun lama.
5. `MOORA_OWNER_PASSWORD=... npm run accounts:setup -- --apply --owner=namaowner` memindahkan akun lama dengan kata sandi yang sama dan membuat owner pertama.
6. `npx firebase deploy --only firestore --project ID_PROJECT` memasang aturan dan indeks.

## APK Android

```bash
npm run tauri:android:init          # sekali saja
npm run tauri:android:build         # APK rilis arm64
npm run tauri:android:build:debug
```

Untuk APK rilis, isi `MOORA_KEYSTORE_FILE`, `MOORA_KEYSTORE_PASSWORD`, `MOORA_KEY_ALIAS`, dan `MOORA_KEY_PASSWORD`. Simpan keystore baik-baik: pembaruan aplikasi hanya bisa dipasang bila ditandatangani dengan keystore yang sama.

Fitur native ada di `android-native/`: pemindai QR/barcode, printer Bluetooth dan USB, berbagi berkas, ikon aplikasi, layar pembuka, status bar dan navbar, jarak aman, serta tombol Kembali. `tools/patch-android-native.mjs` memasangnya ke proyek Android dan aman dijalankan berulang. Printer Wi-Fi/LAN ada di `src-tauri/src/network_printer.rs`.

## Windows

Printer thermal USB atau Bluetooth dipasang dulu di Windows, lalu dipilih di **Pengaturan > Printer > USB / Windows**. Struk dikirim langsung sebagai ESC/POS tanpa dialog (`src-tauri/src/system_printer.rs`).

## Build di GitHub

`.github/workflows/moora.yml` memeriksa tipe, lint, tes, dan hak akses, lalu membuat APK dan EXE. Hasilnya ada di tab **Actions**, bagian **Artifacts**. Secrets yang dipakai: semua nama `VITE_` di atas, ditambah `MOORA_KEYSTORE_BASE64`, `MOORA_KEYSTORE_PASSWORD`, `MOORA_KEY_ALIAS`, dan `MOORA_KEY_PASSWORD`.

## Merilis versi baru

1. Naikkan `version` di `package.json`, lalu samakan di `src-tauri/Cargo.toml`.
2. Tulis perubahannya di `CATATAN-RILIS.md` di bawah nomor versi itu.
3. Gabungkan ke `main`. Setelah semua pemeriksaan lulus, GitHub Actions menerbitkan APK dan pemasang Windows sebagai rilis.

Aplikasi yang terpasang memeriksa rilis terbaru, mengunduhnya, mencocokkan sidik jari SHA-256, lalu memasangnya (**Pengaturan > Tentang**). Di Android, `UpdateCheckJob.kt` memeriksa tiap beberapa jam walau aplikasinya ditutup, mengunduhnya lebih dulu di Wi-Fi, lalu memunculkan notifikasi yang langsung memasang saat diketuk. Android meminta izin memasang aplikasi satu kali. Di Windows, notifikasinya muncul selama aplikasinya berjalan. Nomor versi yang sudah terbit tidak pernah ditimpa.

## Widget Android

Dua widget layar utama: menu cepat dan penjualan hari ini. Isinya diatur di **Pengaturan > Widget Layar Utama**. Widget tidak membaca database sendiri; angkanya dikirim aplikasi selama terbuka, dan dikosongkan saat akun keluar.

## Peta

Peta dari OpenFreeMap, pencarian tempat dari Photon, rute dari layanan OSRM milik OpenStreetMap. Semuanya tanpa kunci dan dipakai bersama banyak orang, jadi tidak ada jaminan selalu tersedia. Bila rutenya gagal dimuat, tombol **Buka di Google Maps** tetap bisa dipakai.

## Notifikasi

Pesanan web baru, pesanan baru di dapur, pesanan siap, dan panggilan pelayan memunculkan bunyi, getar, dan notifikasi perangkat selama aplikasi berjalan.

Pesanan web juga dikabarkan saat aplikasinya ditutup, di Android dan di browser, lewat Firebase Cloud Messaging. Perangkat mendaftar sendiri setelah login dan izin notifikasi diberikan. Pengirimnya adalah server SelfMoora, jadi proyek Vercel itu perlu `FIREBASE_SERVICE_ACCOUNT`, dan Moora versi web perlu `VITE_VAPID_PUBLIC_KEY`. Android tidak mengirim kabar ke aplikasi yang dihentikan lewat **Paksa berhenti** sampai aplikasinya dibuka lagi. Di Windows, notifikasi muncul selama aplikasinya berjalan.

Kabar untuk pelanggan self order dikirim server SelfMoora (`/api/ready`). Bila server itu gagal, Moora memakai pengirim cadangan di `api/ready.ts` pada Moora versi web. Supaya cadangannya aktif, isi `FIREBASE_SERVICE_ACCOUNT` di proyek Vercel Moora, dan `VITE_APP_URL` (variabel repositori GitHub) dengan alamat Moora versi web sebelum membuat APK dan EXE. Bila keduanya gagal, kasir diminta memanggil nomor antriannya.

## Struktur

```
src/app/        rangka aplikasi, menu, dan rute
src/features/   satu folder per fitur: auth, sales, kitchen, inventory, outlets, self-order, ...
src/domain/     aturan murni: peran, dapur, meja, menu, pesanan, tanggal
src/data/       baca dan tulis Firestore: pesanan, stok, menu outlet, akun
src/components/ komponen bersama
src/lib/        printer, bridge native, notifikasi, Firebase
api/            perantara Midtrans dan pengirim cadangan kabar pelanggan
server/         kode yang dipakai api/
src-tauri/      aplikasi Android dan Windows
android-native/ kode Kotlin dan ikon Android
tests/rules/    tes hak akses terhadap emulator
tools/          migrasi data, akun, data contoh, dan pemasang kode Android
```

Setelah aturan database baru aktif, versi aplikasi lama tidak bisa dipakai lagi.

## Lisensi

MIT License, Hak Cipta © 2026 Ahmad Basith.
