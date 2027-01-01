# Moora POS: rancangan

Moora menggantikan dua aplikasi lama: kasir multi outlet dan kasir dengan self order. Satu kode untuk web, Android, dan Windows.

## Keputusan

- **Hak akses** disimpan eksplisit di `accounts/{uid}.access[outlet][modul] = view|edit`. Admin selalu penuh. Owner memakai satu cakupan `*` untuk semua outlet. `grants` adalah gabungannya, dipakai aturan database untuk data yang tidak terikat outlet.
- **Fitur outlet** adalah `kitchen_enabled` dan `self_order_enabled` di dokumen outlet. Hanya admin yang mengubahnya. Peran dapur hanya ditawarkan bila ada outlet yang menyalakan dapur.
- **Pesanan** adalah satu dokumen `transactions/{uuid}` berisi `items`. Stok dan ringkasan harian ditulis dalam batch yang sama, dijaga `revision`.
- **Dapur** memakai `kitchen_status`: `pending, diproses, dimasak, disiapkan, siap, diantarkan`. Akun dapur hanya bisa mengubah tahap.
- **Self order** tidak pernah membaca atau menulis database langsung, kecuali membaca `self_order_status/{uuid}` yang hanya memuat status. Server menghitung ulang harga dan memeriksa stok.
- **Kunci rahasia** tidak ada di aplikasi maupun repositori.

## Pendekatan yang tidak dipakai

- Hak akses per peran saja: tidak memenuhi kebutuhan per akun dan per outlet.
- Self order menulis langsung ke Firestore: pelanggan bisa memalsukan harga dan status lunas.

## Batasan yang diketahui

- Hak akses owner berlaku untuk semua outlet, tidak bisa dibedakan per outlet.
- Aplikasi yang ditutup paksa tidak menerima notifikasi.
- `com.moora.pos` adalah aplikasi baru di Android, jadi dipasang dari awal, bukan sebagai pembaruan.
