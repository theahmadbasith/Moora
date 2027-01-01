/** Pekerjaan admin dari awal sampai tersimpan: outlet, stok, opname, struk, dan printer. */
import assert from 'node:assert/strict';
import { allDocs, launch, open, report, scan, TABLET } from './bantu.mjs';

const browser = await launch();
const { page, errors, shot, fits, go } = await open(browser, 'admin', { viewport: TABLET, prefix: 'kelola' });
const button = (name, root = page) => root.getByRole('button', { name });
const dialog = () => page.getByRole('dialog');
const row = async (collection, id) => (await allDocs(collection)).find(d => d.id === id);
/** Tulisan sampai ke server sesaat setelah layar berubah. */
const until = async (what, check) => {
  for (let i = 0; i < 20; i++) { const found = await check(); if (found) return found; await page.waitForTimeout(300); }
  throw new Error(`tidak tersimpan: ${what}`);
};
const step = async (name, work) => {
  try { await work(); await fits(); console.log(`ok   ${name}`); } catch (e) { await shot(`gagal-${name.replaceAll(' ', '-')}`); errors.push(`${name}: ${e.message}`); }
};

await step('cara melayani dan lokasi outlet', async () => {
  await go('/admin/outlets');
  await page.getByRole('button', { name: 'Peta', exact: true }).click();
  await page.locator('.leaflet-marker-icon').first().waitFor();
  await shot('peta-outlet');
  await page.getByRole('button', { name: 'Daftar', exact: true }).click();
  await button(/^Atur .*Gerobak/).click();
  await page.getByLabel('Koordinat atau tautan Google Maps').fill('https://www.google.com/maps/place/X/@-7.5,110.2,17z/data=!3d-7.481!4d110.219');
  await page.getByText('-7.481, 110.219').waitFor();
  await shot('lokasi');
  await page.getByRole('tab', { name: /Layanan/ }).click();
  await page.getByRole('radio', { name: /Kafe tanpa nomor meja/ }).check();
  await page.getByRole('switch', { name: 'GrabFood' }).click();
  await page.getByLabel('Kenaikan harga GrabFood').fill('15');
  await page.getByLabel('Potongan aplikasi GrabFood').fill('18');
  await shot('layanan');
  await button(/^Simpan/).click();
  const saved = await until('outlet', async () => { const o = await row('outlets', 'gerobak'); return o.service_mode === 'antrian' && o; });
  assert.equal(saved.latitude, -7.481);
  assert.deepEqual(saved.channels.grabfood, { enabled: true, markup: 15, commission: 18 });
  assert.equal(saved.name, 'Moora Gerobak Alun-alun');
});

await step('stok masuk dengan scanner', async () => {
  await page.evaluate(() => localStorage.setItem('moora_active_outlet_id', 'pusat'));
  await go('/admin/inventory');
  await button('Stok masuk').click();
  await scan(page, '8996001600269');
  await scan(page, '8996001600269');
  const qty = page.getByLabel('Jumlah Air Mineral 600 ml');
  assert.equal(await qty.inputValue(), '2');
  await qty.fill('24');
  await page.getByLabel('Harga beli Air Mineral 600 ml').fill('3500');
  await page.getByLabel('Cari barang').fill('cookies');
  await page.getByRole('button', { name: /^Cookies Cokelat/ }).click();
  await page.getByLabel('Supplier').selectOption('roastery');
  await shot('stok-masuk');
  await button(/^Simpan 2 barang/).click();
  await page.getByText('+24').waitFor();
  await until('stok masuk', async () => (await row('outlet_products', 'pusat_air')).stock === 86);
  assert.equal((await row('outlet_products', 'gerobak_air')).stock, 30);
  // (92 x 3.000 + 24 x 3.500) / 116
  assert.equal((await row('products', 'air')).hpp, 3103);
  await shot('riwayat-stok');
});

await step('stok keluar tidak boleh melebihi sisa', async () => {
  await page.getByRole('tab', { name: 'Stok Keluar' }).click();
  await button('Stok keluar').click();
  await scan(page, '8991234567890');
  await button('Rusak').click();
  await page.getByLabel('Jumlah Cookies Cokelat').fill('9999');
  await button(/^Simpan 1 barang/).click();
  await page.getByText(/hanya tersisa/).waitFor();
  await page.getByLabel('Jumlah Cookies Cokelat').fill('2');
  await button(/^Simpan 1 barang/).click();
  // 59 + 1 - 2
  await until('stok keluar', async () => (await row('outlet_products', 'pusat_cookies')).stock === 58);
});

await step('stok opname', async () => {
  await page.getByRole('tab', { name: 'Stok Opname' }).click();
  await button('Mulai opname').click();
  await page.getByRole('progressbar', { name: 'Kemajuan opname' }).waitFor();
  for (let i = 0; i < 3; i++) await scan(page, '8996001600269');
  await until('hitungan scan', async () => (await page.getByLabel('Hitungan Air Mineral 600 ml', { exact: true }).inputValue()) === '3');
  await page.getByLabel('Hitungan Air Mineral 600 ml', { exact: true }).fill('80');
  await page.keyboard.press('Enter');
  await page.getByText('Kurang 6').waitFor();
  await page.getByLabel('Hitungan Cookies Cokelat', { exact: true }).fill('58');
  await page.keyboard.press('Enter');
  await page.getByText('2 dari', { exact: false }).waitFor();
  await shot('opname');
  await button('Selesaikan').click();
  await shot('opname-selesai');
  await button('Selesaikan dan betulkan stok').click();
  await page.getByText('Hasil opname').waitFor();
  await shot('opname-laporan');
  await until('opname', async () => (await row('outlet_products', 'pusat_air')).stock === 80);
  assert.equal((await row('outlet_products', 'pusat_cookies')).stock, 58);
  assert.equal((await allDocs('stock_opnames'))[0].status, 'final');
  await page.keyboard.press('Escape');
});

await step('produk baru dengan varian', async () => {
  await go('/admin/products');
  await page.getByText(/^\d+ produk$/).waitFor();
  await shot('produk');
  await button('Tambah produk').click();
  await page.getByLabel('Nama', { exact: true }).fill('Kopi Uji Varian');
  await page.getByLabel('Harga jual (Rp)').fill('24000');
  await page.getByLabel('Harga modal atau HPP (Rp)').fill('9000');
  await page.getByText('Untung Rp 15.000 per pcs.').waitFor();
  await button('Tambah varian').click();
  await page.getByLabel('Nama varian 1').fill('Ukuran');
  await page.getByLabel('Pilihan 1 Ukuran').fill('Besar');
  await page.getByLabel('Tambahan harga Besar').fill('6000');
  await shot('produk-isi');
  await button('Simpan').click();
  const made = await until('produk', async () => (await allDocs('products')).find(p => p.name === 'Kopi Uji Varian'));
  assert.equal(made.sku, 'KUV0001');
  assert.deepEqual(made.variants[0].options, [{ name: 'Besar', price: 6000 }]);
  await page.getByLabel('Cari produk').fill('kopi uji');
  await button('Hapus Kopi Uji Varian').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus' }).click();
  await until('hapus produk', async () => !(await allDocs('products')).some(p => p.name === 'Kopi Uji Varian'));
});

await step('metode pembayaran', async () => {
  await go('/admin/settings?tab=pembayaran');
  await button('Tambah metode').click();
  await page.getByRole('button', { name: 'E-wallet' }).click();
  await page.getByRole('button', { name: 'DANA', exact: true }).click();
  await page.getByLabel('Nomor HP').fill('081200000009');
  await shot('metode-isi');
  await button('Simpan').last().click();
  const method = await until('metode', async () => (await allDocs('payment_methods')).find(m => m.name === 'DANA'));
  assert.equal(method.account_number, '081200000009');
  await shot('metode');
});

await step('banner promo', async () => {
  await go('/admin/self-order/banners');
  await button('Buat banner').click();
  const title = page.getByRole('textbox', { name: 'Judul', exact: true });
  await title.fill('Kopi hemat pagi');
  const layer = page.locator('[data-layer="title"]');
  await layer.getByText('Kopi hemat pagi').waitFor();
  const before = await layer.boundingBox();
  await page.mouse.move(before.x + 20, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + 140, before.y + before.height / 2 + 10, { steps: 6 });
  await page.mouse.up();
  assert.ok((await layer.boundingBox()).x > before.x + 60, 'judul ikut bergeser');
  await button('Urungkan').click();
  assert.ok(Math.abs((await layer.boundingBox()).x - before.x) < 2, 'geseran bisa diurungkan');
  await button('Ulangi').click();
  await page.getByLabel('Tautan tombol').fill('javascript:alert(1)');
  await button('Simpan').click();
  await page.getByText('Tautan tombol harus alamat web').waitFor();
  await page.getByLabel('Tautan tombol').fill('');
  await shot('banner-editor');
  await page.getByRole('tab', { name: 'Latar' }).click();
  await button('Warna awal #15803d').click();
  await button('Simpan').click();
  const saved = await until('banner', async () => (await allDocs('banners')).find(b => b.title === 'Kopi hemat pagi'));
  assert.match(saved.bg_gradient, /#15803d/);
  assert.equal(saved.is_active, true);
  await page.getByRole('switch', { name: 'Tampilkan Kopi hemat pagi' }).waitFor();
  await shot('banner');
});

await step('geser urutan dan nomor WhatsApp self order', async () => {
  await go('/admin/settings?tab=pembayaran');
  const rows = page.locator('[data-urut]');
  const names = () => rows.locator('p.font-semibold').allTextContents();
  await rows.nth(1).waitFor();
  const before = await names();
  const from = await rows.nth(0).locator('[aria-hidden=true]').first().boundingBox();
  const to = await rows.nth(1).boundingBox();
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  await until('urutan metode', async () => (await names())[1] === before[0]);
  await go('/admin/self-order/settings');
  await button('Boleh diisi').click();
  await until('pilihan nomor', async () => (await allDocs('outlets')).some(o => o.ask_whatsapp === 'opsional'));
  await shot('self-order-nomor');
});

await step('info toko', async () => {
  await go('/admin/settings?tab=toko');
  await page.getByLabel('Telepon').fill('081234567890123');
  await button('Simpan').click();
  await until('telepon', async () => (await allDocs('store_settings')).some(s => s.phone === '081234567890123'));
  await shot('info-toko');
});

await step('label barcode', async () => {
  await go('/admin/barcode');
  await page.getByLabel('Cari barang').fill('air mineral');
  await page.getByRole('button', { name: /^Tambah Air Mineral/ }).first().click();
  await page.getByLabel('Jumlah Air Mineral 600 ml', { exact: true }).fill('12');
  await button('Cetak 12 label').waitFor();
  await shot('barcode');
});

await step('beranda', async () => {
  await go('/admin');
  await page.getByRole('navigation', { name: 'Akses cepat' }).getByRole('link', { name: 'Kasir' }).waitFor();
  await button('30 hari').click();
  await shot('beranda');
  await page.getByRole('link', { name: /Lunas/ }).first().scrollIntoViewIfNeeded();
  await shot('beranda-terbaru');
});

await step('laporan dan Excel', async () => {
  await go('/admin/reports');
  await button('30 hari').click();
  await page.getByText('Laba bersih').first().waitFor();
  await shot('laporan');
  await page.getByRole('group', { name: 'Isi grafik' }).getByRole('button', { name: 'Kategori' }).click();
  await button('Grafik garis').click();
  await page.getByText('Lima kategori teratas').waitFor();
  await page.getByText('Lihat sebagai tabel').scrollIntoViewIfNeeded();
  await shot('laporan-garis');
  await page.getByRole('heading', { name: 'Laba rugi' }).waitFor();
  await button('Cetak atau bagikan').click();
  await dialog().locator('svg[aria-label="Lima kategori teratas"]').scrollIntoViewIfNeeded();
  await shot('laporan-kertas');
  await page.getByText('Ubah pesan WhatsApp').click();
  await page.getByLabel('Pesan WhatsApp', { exact: true }).fill('Laporan untuk pemilik');
  const file = page.waitForEvent('download');
  await button('Simpan Excel').click();
  assert.match((await file).suggestedFilename(), /^Laporan penjualan .*\.xlsx$/);
  await shot('laporan-cetak');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Stok', exact: true }).click();
  await page.getByText('Semua barang').waitFor();
  await shot('laporan-stok');
});

await step('voucher, pengeluaran, dan riwayat', async () => {
  await go('/admin/vouchers');
  await button('Buat voucher').click();
  await page.getByLabel('Kode').fill('uji10');
  await page.getByLabel('Potongan', { exact: true }).fill('10');
  await page.getByLabel(/^Berlaku sampai/).fill('2030-12-31');
  await page.getByRole('switch', { name: 'Tampilkan di self order' }).click();
  await button('Simpan').click();
  const voucher = await until('voucher', async () => (await allDocs('vouchers')).find(v => v.code === 'UJI10'));
  assert.equal(voucher.show_in_customer_app, true);
  assert.equal(voucher.valid_until, '2030-12-31T23:59:59+07:00');
  await shot('voucher');
  await go('/admin/expenses');
  await button('Catat pengeluaran').click();
  await page.getByLabel('Untuk apa').fill('Beli es batu');
  await page.getByLabel('Jumlah (Rp)').fill('35000');
  await shot('pengeluaran-isi');
  await button('Simpan').click();
  const spent = await until('pengeluaran', async () => (await allDocs('expenses')).find(e => e.title === 'Beli es batu'));
  assert.equal(spent.amount, 35000);
  await shot('pengeluaran');
  await go('/admin/history');
  await page.getByRole('button', { name: /^Lihat / }).first().click();
  await button('Struk dan cetak').waitFor();
  await shot('riwayat');
  await page.keyboard.press('Escape');
});

await step('tampilan struk', async () => {
  await go('/admin/settings?tab=struk');
  await button('80 mm').click();
  await button('Minimarket').click();
  await page.getByLabel('Teks 1', { exact: true }).fill('Terima kasih, ditunggu lagi');
  await page.getByRole('region', { name: 'Pratinjau struk' }).getByText('Terima kasih, ditunggu lagi').waitFor();
  await shot('struk');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await until('struk', async () => JSON.stringify(await allDocs('store_settings')).includes('ditunggu lagi'));
  await page.reload();
  await page.getByRole('button', { name: '80 mm', pressed: true }).waitFor();
});

await step('produk dari Excel dan cadangan', async () => {
  await go('/admin/settings?tab=data');
  const csv = 'Nama Produk,Kategori,Harga Jual,HPP,Stok,Satuan\nTeh Impor,Non Kopi,"12.000",4000,30,cup\nSalah Harga,Kopi,mahal,,,\n';
  await page.locator('input[accept*=".csv"]:enabled').waitFor({ state: 'attached' });
  await page.locator('input[accept*=".csv"]:enabled').setInputFiles({ name: 'produk.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByText(/Salah Harga.*tidak terbaca/).waitFor();
  await shot('impor-produk');
  await button('Simpan 1 produk').click();
  const added = await until('produk impor', async () => (await allDocs('products')).find(p => p.name === 'Teh Impor'));
  assert.equal(added.price, 12000);
  assert.equal(added.category_id, 'nonkopi');
  const file = page.waitForEvent('download');
  await button('Simpan cadangan').click();
  assert.match((await file).suggestedFilename(), /^moora-cadangan-.*\.json$/);
  await go('/admin/settings?tab=tentang');
  await page.getByText('Keadaan perangkat').waitFor();
  await shot('tentang');
});

await step('printer', async () => {
  await go('/admin/settings?tab=printer');
  await button('Hubungkan printer').first().click();
  await button(/^Cetak sistem/, dialog()).click();
  await button('Tes cetak').waitFor();
  await shot('printer');
});

await browser.close();
report(errors);
