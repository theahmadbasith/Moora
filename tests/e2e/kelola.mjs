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

await step('label barcode', async () => {
  await go('/admin/barcode');
  await page.getByLabel('Cari barang').fill('air mineral');
  await page.getByRole('button', { name: /^Tambah Air Mineral/ }).first().click();
  await page.getByLabel('Jumlah Air Mineral 600 ml', { exact: true }).fill('12');
  await button('Cetak 12 label').waitFor();
  await shot('barcode');
});

await step('laporan dan Excel', async () => {
  await go('/admin/reports');
  await button('30 hari').click();
  await page.getByText('Laba bersih').first().waitFor();
  await shot('laporan');
  await button('Cetak atau bagikan').click();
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
  await button('Simpan').click();
  const voucher = await until('voucher', async () => (await allDocs('vouchers')).find(v => v.code === 'UJI10'));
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

await step('printer', async () => {
  await go('/admin/settings?tab=printer');
  await button('Hubungkan printer').first().click();
  await button(/^Cetak sistem/, dialog()).click();
  await button('Tes cetak').waitFor();
  await shot('printer');
});

await browser.close();
report(errors);
