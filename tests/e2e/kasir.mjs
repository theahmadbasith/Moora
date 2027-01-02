/** Satu hari kerja kasir di tablet: buka shift, berbagai cara jual dan bayar, tanpa internet, lalu tutup shift. */
import assert from 'node:assert/strict';
import {
  allDocs,
  chosen,
  launch,
  open,
  PIN,
  report,
  scan,
  setNumber,
  TABLET,
} from './bantu.mjs';

const browser = await launch();
const { page, errors, shot, fits, go, context } = await open(
  browser,
  'kasir1',
  { viewport: TABLET, prefix: 'jual' },
);
const button = (name, root = page) => root.getByRole('button', { name });
const dialog = () => page.getByRole('dialog');
const cart = page
  .getByRole('region', { name: 'Keranjang' })
  .filter({ visible: true });
const pick = (id) => page.locator(`[data-product="${id}"]`).click();
const text = (id) => page.getByTestId(id).innerText();
/** Menekan papan angka di layar, seperti di tablet. */
const enterPin = async (pin) => {
  for (const digit of pin)
    await page.getByRole('button', { name: digit, exact: true }).click();
};
const finish = async () => {
  await page.getByText('lunas', { exact: false }).first().waitFor();
  await button('Transaksi baru').click();
  await dialog().waitFor({ state: 'hidden' });
};
const step = async (name, work) => {
  if (!chosen(name)) return;
  try {
    await work();
    console.log(`ok   ${name}`);
  } catch (e) {
    await shot(`gagal-${name.replaceAll(' ', '-')}`);
    throw new Error(`${name}: ${e.message}`);
  }
};

try {
  await go('/admin/cashier');
  await step('buka shift', async () => {
    await button('Buka shift').click();
    await page.getByLabel('Modal awal').fill('200000');
    await button('Buka shift', dialog()).click();
    // PIN yang salah ditolak, dan shift belum terbuka.
    const pin = page.getByRole('dialog', { name: 'Buka shift', exact: true });
    await pin.getByText('Masukkan PIN Anda.').waitFor();
    await shot('pin');
    await enterPin('493810');
    await pin.getByText('PIN salah.').waitFor();
    assert.equal((await allDocs('shifts')).length, 0);
    await enterPin(PIN);
    await page.getByRole('button', { name: /^Shift \d/ }).waitFor();
  });

  await step('scan, varian, dan voucher', async () => {
    await cart.getByRole('radio', { name: 'Bawa pulang' }).click();
    await pick('americano');
    await scan(page, '8991234567890');
    await cart.getByText('Cookies Cokelat').waitFor();
    // Hasil scan tidak boleh tertinggal di kotak pencarian.
    await page.getByLabel('Cari menu').focus();
    await scan(page, '8996001600269');
    await cart.getByText('Air Mineral').waitFor();
    assert.equal(await page.getByLabel('Cari menu').inputValue(), '');
    await button('Hapus Air Mineral 600 ml', cart).click();
    await pick('kopsus');
    await shot('varian');
    await button('Besar', dialog()).click();
    await button(/^Tambah Rp/, dialog()).click();
    await button('Tambah potongan', cart).click();
    await page
      .getByLabel('Kode voucher')
      .or(page.getByLabel('Voucher'))
      .first()
      .fill('KADALUARSA');
    await button('Pakai', dialog()).first().click();
    await page.getByText('Masa berlaku voucher sudah habis.').waitFor();
    await button(/HEMAT10/, dialog()).click();
    await button('Isi nomor WhatsApp pelanggan', cart).click();
    await page
      .getByLabel('Nomor WhatsApp pelanggan', { exact: true })
      .fill('0812 3456 789');
    await shot('keranjang');
    await fits();
    await button(/^Bayar/, cart).click();
    assert.equal(await text('sisa-tagihan'), 'Rp 45.000');
    await button('50.000', dialog()).click();
    await shot('bayar-tunai');
    await button(/^Terima/, dialog()).click();
    assert.equal(await text('kembalian'), 'Rp 5.000');
    let known = false;
    for (let i = 0; i < 20 && !known; i++) {
      known = (await allDocs('transactions')).some(
        (o) => o.whatsapp === '628123456789',
      );
      if (!known) await page.waitForTimeout(300);
    }
    assert.ok(known, 'nomor pelanggan tersimpan');
    await shot('selesai');
    await button(/Lihat struk/).click();
    await button(/Struk pelanggan/).click();
    await shot('struk');
    await page.keyboard.press('Escape');
    await page
      .getByRole('dialog', { name: /^Struk/ })
      .waitFor({ state: 'hidden' });
    await finish();
  });

  await step('bagi rata tunai dan QRIS', async () => {
    await pick('nasgor');
    await button(/^Bayar/, cart).click();
    await page.getByRole('radio', { name: 'Bagi rata' }).click();
    await button(/^Terima Rp 14.000/, dialog()).click();
    assert.equal(await text('sisa-tagihan'), 'Rp 14.000');
    await page.getByRole('radio', { name: 'QRIS' }).click();
    await shot('bagi-rata');
    await button(/^Tagih/, dialog()).click();
    await page.waitForTimeout(800);
    await shot('qris');
    await button('Sudah diterima').click();
    await finish();
  });

  await step('simpan bill meja lalu bayar per menu', async () => {
    await cart.getByRole('radio', { name: 'Makan di sini' }).click();
    await pick('latte');
    await pick('esteh');
    await button(/^Bayar/, cart).click();
    await page.getByText('Pilih nomor meja terlebih dahulu.').waitFor();
    await page
      .getByRole('combobox', { name: 'Nomor meja' })
      .filter({ visible: true })
      .click();
    await page.getByRole('option', { name: /Meja 1, Lantai 1/ }).click();
    await button('Simpan', cart).click();
    await button(/^Belum dibayar \d/).click();
    await page.getByRole('dialog').getByText('Cafe Latte').click();
    await button(/^Bayar/, cart).click();
    await page.getByRole('radio', { name: 'Per menu' }).click();
    await button('Pilih Cafe Latte', dialog()).click();
    await shot('per-menu');
    await button(/^Terima Rp 22.000/, dialog()).click();
    assert.equal(await text('sisa-tagihan'), 'Rp 8.000');
    await button('Pilih Es Teh Manis', dialog()).click();
    await button(/^Terima Rp 8.000/, dialog()).click();
    await finish();
  });

  await step('harga berubah saat keranjang terisi', async () => {
    const latte = (await allDocs('outlet_products')).find(
      (row) => row.id === 'pusat_latte',
    );
    await cart.getByRole('radio', { name: 'Bawa pulang' }).click();
    await pick('latte');
    await button(/^Bayar\s*Rp 22\.000/, cart).waitFor();
    await setNumber('outlet_products/pusat_latte', 'price', 25000);
    await button(/^Bayar\s*Rp 25\.000/, cart).waitFor();
    await shot('harga-berubah');
    // Setelah angkanya disebut ke pelanggan, tagihannya tidak boleh bergeser.
    await button(/^Bayar/, cart).click();
    await setNumber('outlet_products/pusat_latte', 'price', latte.price);
    await page.waitForTimeout(1000);
    assert.equal(await text('sisa-tagihan'), 'Rp 25.000');
    await page.keyboard.press('Escape');
    await button(/^Bayar\s*Rp 22\.000/, cart).waitFor();
    await button('Kosongkan', cart).click();
  });

  await step('papan meja', async () => {
    await pick('esteh');
    await button(/^Meja/).click();
    await dialog()
      .getByRole('button', { name: /^Meja 2, kosong/ })
      .first()
      .click();
    await dialog().waitFor({ state: 'hidden' });
    await button('Simpan', cart).click();
    await button(/^Meja/).click();
    const taken = dialog().getByRole('button', { name: /^Meja 2, terisi/ });
    await taken.waitFor();
    await shot('papan-meja');
    await taken.click();
    await cart.getByText('Es Teh Manis').waitFor();
    await button(/^Bayar/, cart).click();
    await button(/^Terima Rp 8.000/, dialog()).click();
    await finish();
  });

  await step('pesanan GoFood', async () => {
    await cart.getByRole('radio', { name: 'Ojek online' }).click();
    await cart.getByLabel(/Nomor pesanan/).fill('F-1234');
    // Harga khusus dipakai, dan menu yang tidak dijual di GoFood tidak tampil.
    await page.locator('[data-product="latte"]').getByText('28.000').waitFor();
    assert.equal(await page.locator('[data-product="cookies"]').count(), 0);
    await pick('americano');
    await shot('gofood');
    await button(/^Simpan GoFood/, cart).click();
    await finish();
  });

  await step('tanpa internet', async () => {
    await context.setOffline(true);
    await pick('air');
    await button(/^Bayar/, cart).click();
    await button(/^Terima/, dialog()).click();
    await page.getByText('Tanpa internet', { exact: true }).waitFor();
    await shot('offline');
    await finish();
    await page.reload().catch(() => {});
    await context.setOffline(false);
  });

  await step('pesanan offline terkirim', async () => {
    await go('/admin/cashier');
    let sent;
    for (let i = 0; i < 20 && !sent; i++) {
      sent = (await allDocs('transactions')).find(
        (t) => t.total === 6000 && !t.id.startsWith('demo'),
      );
      if (!sent) await page.waitForTimeout(500);
    }
    assert.ok(sent, 'pesanan offline tidak sampai ke server');
  });

  await step('data pesanan benar', async () => {
    const sales = (await allDocs('transactions')).filter(
      (t) => !t.id.startsWith('demo'),
    );
    assert.deepEqual(
      sales.map((t) => t.total).sort((a, b) => a - b),
      [6000, 8000, 18000, 28000, 30000, 45000],
    );
    assert.ok(sales.every((t) => t.status === 'lunas' && t.queue_number));
    const online = sales.find((t) => t.channel === 'gofood');
    assert.equal(online.channel_commission, 3600);
    assert.equal(online.profit, 18000 - 5000 - 3600);
    const first = sales.find((t) => t.total === 45000);
    assert.equal(first.profit, 45000 - 5000 - 5000 - 7000);
    const stock = await allDocs('outlet_products');
    assert.equal(
      stock.find((s) => s.id === 'pusat_cookies').stock,
      20 + 13 * 3 - 1,
    );
  });

  await step('kas kecil dan tutup shift', async () => {
    await page.getByRole('button', { name: /^Shift \d/ }).click();
    await page.getByRole('menuitem', { name: 'Kas keluar atau masuk' }).click();
    await page.getByLabel('Jumlah', { exact: true }).fill('25000');
    await page.getByLabel('Keperluan').fill('Beli es batu');
    await shot('kas-kecil');
    await button('Simpan', dialog()).click();
    await page.getByText('Masukkan PIN Anda.').waitFor();
    await page.keyboard.type(PIN);
    await dialog().waitFor({ state: 'hidden' });
    await go('/admin/shifts');
    await shot('shift');
    await page.getByText('Jumlah saja', { exact: true }).click();
    await page.getByLabel('Uang di laci').fill('278000');
    await page.getByText('Uang pas').first().waitFor();
    await button('Tutup shift').click();
    await enterPin(PIN);
    await page.getByRole('heading', { name: 'Laporan tutup shift' }).waitFor();
    await shot('laporan-shift');
    const [shift] = await allDocs('shifts');
    assert.equal(shift.status, 'closed');
    // 200.000 + 45.000 + 14.000 + 30.000 + 8.000 + 6.000 - 25.000
    assert.equal(shift.expected_cash, 278000);
  });
} catch (e) {
  errors.push(e.message);
} finally {
  await browser.close();
}
report(errors);
