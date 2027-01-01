/** Teks bahasa Indonesia adalah kuncinya; yang belum diterjemahkan tetap tampil dalam bahasa Indonesia. */
import { useAppConfig } from './app-config';

export const EN: Record<string, string> = {
  // Menu
  'Beranda': 'Dashboard', 'Penjualan': 'Sales', 'Kasir': 'Cashier', 'Pesanan Aktif': 'Open Orders', 'Shift & Kas': 'Shifts & Cash',
  'Riwayat Transaksi': 'Transaction History', 'Pelanggan': 'Customers', 'Voucher Diskon': 'Discount Vouchers', 'Inventori': 'Inventory',
  'Daftar Produk': 'Products', 'Manajemen Stok': 'Stock Management', 'Cetak Barcode': 'Print Barcodes', 'Outlet & Akun': 'Outlets & Accounts',
  'Merek & Outlet': 'Brands & Outlets', 'Akun': 'Accounts', 'Keuangan': 'Finance', 'Pengeluaran': 'Expenses', 'Laporan Bisnis': 'Business Reports',
  'Pengaturan': 'Settings',
  // Keterangan halaman
  'Ringkasan penjualan': 'Sales summary', 'Catat transaksi penjualan': 'Record sales transactions',
  'Pesanan yang belum dibayar atau belum diserahkan': 'Orders not yet paid or handed over', 'Buka dan tutup shift dengan hitung uang laci': 'Open and close shifts with a cash count',
  'Daftar transaksi yang sudah tercatat': 'All recorded transactions', 'Riwayat belanja pelanggan': 'Customer purchase history',
  'Atur diskon dan potongan harga': 'Manage discounts and price cuts', 'Kelola produk, varian, harga, dan HPP': 'Manage products, variants, prices, and cost',
  'Stok masuk, keluar, opname, dan supplier': 'Stock in, out, counts, and suppliers', 'Buat dan cetak label produk': 'Create and print product labels',
  'Atur outlet, akun login, menu, harga, dan stoknya': 'Manage outlets with their logins, menus, prices, and stock',
  'Kelola akun dan hak akses tiap outlet': 'Manage accounts and access for each outlet', 'Catat biaya operasional': 'Record operating costs',
  'Laba, penjualan, dan pergerakan stok': 'Profit, sales, and stock movement', 'Toko, fitur outlet, struk, printer, dan pembayaran': 'Store, outlet features, receipts, printers, and payments',
  'Dapur': 'Kitchen', 'Papan pesanan yang sedang disiapkan': 'Board of orders being prepared', 'QRIS Dinamis': 'Dynamic QRIS', 'Ubah QRIS statis menjadi QRIS dengan nominal': 'Turn a static QRIS into one with an amount',
  'Self Order': 'Self Order', 'Meja & QR': 'Tables & QR', 'Banner Promo': 'Promo Banners', 'Pengaturan Self Order': 'Self Order Settings', 'Buka tutup, pengantaran, split bill, dan tema': 'Opening, delivery, split bill, and theme',
  'Kelola area, meja, dan QR pemesanan tiap meja': 'Manage areas, tables, and the ordering QR for each table', 'Desain banner di halaman self order': 'Design banners for the self-order page',
  // Grafik dan pintasan beranda
  'Jam ramai': 'Busy hours', 'dari sebelumnya': 'from previous', 'Periode ini': 'This period', 'Periode sebelumnya': 'Previous period', 'Sebelumnya': 'Previous', 'Semua': 'All',
  'Habis': 'Sold out', 'Waktu': 'Time', 'Jumlah': 'Amount', 'Pesanan': 'Orders', 'Riwayat': 'History', 'Laporan': 'Reports', 'Produk': 'Products', 'Stok': 'Stock', 'Biaya': 'Expenses',
  // Kerangka
  'Kasir Multi Outlet': 'Multi-Outlet POS', 'Langsung ke konten': 'Skip to content', 'Navigasi utama': 'Main navigation', 'Tutup menu': 'Close menu', 'Menu aplikasi': 'App menu', 'Cari halaman': 'Search menu', 'Hapus pencarian': 'Clear search',
  'Menu tidak ditemukan.': 'No menu found.', 'Keluar dari akun': 'Sign out of account', 'Lebarkan menu': 'Expand menu', 'Ciutkan menu': 'Collapse menu',
  'Buka atau tutup menu': 'Toggle menu', 'Pilih bahasa': 'Choose language', 'Mode terang': 'Light mode', 'Mode gelap': 'Dark mode',
  'Layar penuh': 'Full screen', 'Keluar layar penuh': 'Exit full screen', 'Menu pengguna': 'User menu', 'Profil Saya': 'My Profile', 'Keluar': 'Log out',
  'Akhiri sesi dan kembali ke halaman login?': 'End this session and return to the login page?', 'Batal': 'Cancel', 'Nama lengkap': 'Full name',
  'Nomor WhatsApp': 'WhatsApp number', 'Peran': 'Role', 'Tekan sekali lagi untuk keluar': 'Press back again to exit',
  // Kustomisasi
  'Kustomisasi tampilan': 'Customize display', 'Kustomisasi': 'Customize', 'Sesuaikan tampilan di perangkat ini.': 'Adjust the display on this device.',
  'Bahasa': 'Language', 'Mode Tema': 'Theme Mode', 'Terang': 'Light', 'Gelap': 'Dark', 'Warna Sidebar': 'Sidebar Color', 'Warna toko': 'Store color', 'Putih': 'White', 'Tata Letak Menu': 'Menu Layout',
  'Vertikal': 'Vertical', 'Horizontal': 'Horizontal', 'Tata Letak Konten': 'Content Layout', 'Penuh': 'Full', 'Kotak': 'Boxed',
  'Kembalikan ke Bawaan': 'Reset to Default', 'Tutup': 'Close',
  // Login
  'SISTEM KASIR MULTI OUTLET': 'MULTI-OUTLET POS SYSTEM', 'Transaksi cepat.': 'Faster checkout.', 'Semua outlet terkendali.': 'Every outlet under control.',
  'Kelola penjualan, stok, dan laporan semua merek dan outlet dalam satu aplikasi.': 'Manage sales, stock, and reports for every brand and outlet in one app.',
  'Kasir online & offline': 'Online & offline POS', 'Stok per outlet': 'Stock per outlet', 'Laporan penjualan': 'Sales reports',
  'Selamat Datang Kembali': 'Welcome Back', 'Silakan login menggunakan username dan kata sandi Anda.': 'Please log in with your username and password.',
  'Kata Sandi': 'Password', 'Masukkan username': 'Enter your username', 'Masukkan kata sandi': 'Enter your password',
  'Tampilkan kata sandi': 'Show password', 'Sembunyikan kata sandi': 'Hide password', 'Memproses…': 'Processing…',
  'Username dan kata sandi wajib diisi.': 'Username and password are required.',
  // Dashboard
  'Akses cepat': 'Quick access', 'Transaksi terbaru': 'Latest transactions', 'Belum ada transaksi di periode ini.': 'No transactions in this period.', 'Lunas': 'Paid', 'Dibatalkan': 'Voided', 'Belum dibayar': 'Unpaid',
  'Bentuk grafik': 'Chart type', 'Grafik batang': 'Bar chart', 'Grafik garis': 'Line chart', 'Layar Perangkat': 'Device Screen', 'Selalu menyala': 'Always on', 'Ikuti perangkat': 'Follow device',
  'Hari ini': 'Today', '7 hari': '7 days', '30 hari': '30 days', 'Periode': 'Period', 'Merek atau outlet': 'Brand or outlet',
  'Semua merek & outlet': 'All brands & outlets', 'Merek': 'Brand', 'Memuat data...': 'Loading data...', 'Transaksi': 'Transactions',
  'Rata-rata per transaksi': 'Average per transaction', 'Laba kotor': 'Gross profit', 'Diskon': 'Discounts', 'Grafik penjualan': 'Sales chart',
  'Per jam, WIB': 'Hourly, WIB', 'Per hari, WIB': 'Daily, WIB', 'Lihat sebagai tabel': 'View as table', 'transaksi': 'transactions',
  'Belum ada penjualan di periode ini.': 'No sales in this period yet.', 'Performa outlet': 'Outlet performance', 'Belum ada outlet.': 'No outlets yet.',
  'Tambah outlet': 'Add an outlet', 'Produk terlaris': 'Best sellers', 'terjual': 'sold', 'Metode pembayaran': 'Payment methods', 'pembayaran': 'payments',
  'Kategori': 'Categories', 'item': 'items', 'Pembatalan': 'Voided orders', 'pesanan': 'orders', 'Tidak ada pembatalan.': 'No voided orders.',
  'Stok menipis': 'Low stock', 'produk perlu diisi': 'products need restocking', 'Sisa': 'Left', 'Semua stok di atas batas.': 'All stock is above its minimum.',
  'Tanpa kategori': 'Uncategorized',
  // Pengaturan
  'Informasi Toko': 'Store Information', 'Nama, logo, pajak, meja, dan warna aplikasi': 'Name, logo, tax, tables, and app color',
  'Sesi Stok Outlet': 'Outlet Stock Sessions', 'Catat stok awal dan tutup stok harian': 'Record opening and closing stock each day',
  'Struk': 'Receipts', 'Tata letak, teks, dan logo struk': 'Receipt layout, text, and logo', 'Printer': 'Printers',
  'Printer struk dan label di perangkat ini': 'Receipt and label printers on this device', 'Metode Pembayaran': 'Payment Methods',
  'Tunai, transfer, e-wallet, dan QRIS': 'Cash, transfer, e-wallet, and QRIS', 'Data & Backup': 'Data & Backup',
  'Backup, impor, dan ekspor data': 'Back up, import, and export data', 'Tentang': 'About', 'Versi aplikasi dan bantuan': 'App version and support',
  'Kembali ke pengaturan': 'Back to settings', 'Stok Masuk': 'Stock In', 'Stok Keluar': 'Stock Out', 'Supplier': 'Suppliers',
};

export const translate = (text: string, language: 'id' | 'en') => (language === 'en' ? EN[text] ?? text : text);

export function useT(): (text: string) => string {
  const { language } = useAppConfig();
  return text => translate(text, language);
}
