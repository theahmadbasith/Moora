/** Pekerjaan admin dari awal sampai tersimpan: outlet, stok, opname, struk, dan printer. */
import assert from 'node:assert/strict';
import {
  allDocs,
  chosen,
  launch,
  open,
  report,
  scan,
  TABLET,
} from './bantu.mjs';

const browser = await launch();
const { page, errors, shot, fits, go } = await open(browser, 'admin', {
  viewport: TABLET,
  prefix: 'kelola',
});
const button = (name, root = page) => root.getByRole('button', { name });
const dialog = () => page.getByRole('dialog');
/** Memilih isi dropdown buatan sendiri. */
const pick = async (label, option) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
};
const row = async (collection, id) =>
  (await allDocs(collection)).find((d) => d.id === id);
/** Tulisan sampai ke server sesaat setelah layar berubah. */
const until = async (what, check) => {
  for (let i = 0; i < 20; i++) {
    const found = await check();
    if (found) return found;
    await page.waitForTimeout(300);
  }
  throw new Error(`tidak tersimpan: ${what}`);
};
const step = async (name, work) => {
  if (!chosen(name)) return;
  try {
    await work();
    await fits();
    console.log(`ok   ${name}`);
  } catch (e) {
    await shot(`gagal-${name.replaceAll(' ', '-')}`);
    errors.push(`${name}: ${e.message}`);
  }
};

await step('cara melayani dan lokasi outlet', async () => {
  await go('/admin/outlets');
  await page.getByRole('button', { name: 'Peta', exact: true }).click();
  await page.locator('.moora-pin').first().waitFor();
  await shot('peta-outlet');
  await page.getByRole('button', { name: 'Daftar', exact: true }).click();
  await button(/^Atur .*Gerobak/).click();
  await page
    .getByPlaceholder('Cari tempat atau alamat')
    .fill(
      'https://www.google.com/maps/place/X/@-7.5,110.2,17z/data=!3d-7.481!4d110.219',
    );
  await page.keyboard.press('Enter');
  await page.locator('.moora-pin').first().waitFor();
  await shot('lokasi');
  await page.getByRole('tab', { name: /Layanan/ }).click();
  await page.getByRole('radio', { name: /Kafe tanpa nomor meja/ }).click();
  await page.getByRole('switch', { name: 'GrabFood' }).click();
  await page.getByLabel('Kenaikan harga GrabFood').fill('15');
  await page.getByLabel('Potongan aplikasi GrabFood').fill('18');
  await shot('layanan');
  await button(/^Simpan/).click();
  const saved = await until('outlet', async () => {
    const o = await row('outlets', 'gerobak');
    return o.service_mode === 'antrian' && o;
  });
  assert.equal(saved.latitude, -7.481);
  assert.deepEqual(saved.channels.grabfood, {
    enabled: true,
    markup: 15,
    commission: 18,
  });
  assert.equal(saved.name, 'Moora Gerobak Alun-alun');
});

await step('stok masuk dengan scanner', async () => {
  await page.evaluate(() =>
    localStorage.setItem('moora_active_outlet_id', 'pusat'),
  );
  await go('/admin/inventory');
  await button('Stok masuk').click();
  await scan(page, '8996001600269');
  await scan(page, '8996001600269');
  const qty = page.getByLabel('Jumlah Air Mineral 600 ml', { exact: true });
  assert.equal(await qty.inputValue(), '2');
  await qty.fill('24');
  await page.getByLabel('Harga beli Air Mineral 600 ml').fill('3500');
  await page.getByLabel('Cari barang').fill('cookies');
  await page
    .getByRole('button', { name: /^Cookies Cokelat/ })
    .first()
    .click();
  await pick('Supplier', /Roastery/i);
  await shot('stok-masuk');
  await button(/^Simpan 2 barang/).click();
  await page.getByText('+24').waitFor();
  await until(
    'stok masuk',
    async () => (await row('outlet_products', 'pusat_air')).stock === 86,
  );
  assert.equal((await row('outlet_products', 'gerobak_air')).stock, 30);
  // (92 x 3.000 + 24 x 3.500) / 116
  assert.equal((await row('products', 'air')).hpp, 3103);
  await shot('riwayat-stok');
});

await step('stok keluar tidak boleh melebihi sisa', async () => {
  await page.getByRole('tab', { name: 'Stok Keluar' }).click();
  await button('Stok keluar').click();
  await scan(page, '8991234567890');
  await page.getByRole('radio', { name: 'Rusak' }).click();
  await page.getByLabel('Jumlah Cookies Cokelat', { exact: true }).fill('9999');
  await button(/^Simpan 1 barang/).click();
  await page.getByText(/hanya tersisa/).waitFor();
  await page.getByLabel('Jumlah Cookies Cokelat', { exact: true }).fill('2');
  await button(/^Simpan 1 barang/).click();
  // 59 + 1 - 2
  await until(
    'stok keluar',
    async () => (await row('outlet_products', 'pusat_cookies')).stock === 58,
  );
});

await step('stok opname', async () => {
  await page.getByRole('tab', { name: 'Stok Opname' }).click();
  await button('Mulai opname').click();
  await page.getByRole('progressbar', { name: 'Kemajuan opname' }).waitFor();
  for (let i = 0; i < 3; i++) await scan(page, '8996001600269');
  await until(
    'hitungan scan',
    async () =>
      (await page
        .getByLabel('Hitungan Air Mineral 600 ml', { exact: true })
        .inputValue()) === '3',
  );
  await page
    .getByLabel('Hitungan Air Mineral 600 ml', { exact: true })
    .fill('80');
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
  await until(
    'opname',
    async () => (await row('outlet_products', 'pusat_air')).stock === 80,
  );
  assert.equal((await row('outlet_products', 'pusat_cookies')).stock, 58);
  assert.equal((await allDocs('stock_opnames'))[0].status, 'final');
  await page.keyboard.press('Escape');
});

await step('produk baru dengan varian', async () => {
  await go('/admin/products');
  await button('Ubah Americano').waitFor();
  await shot('produk');
  await button('Tambah produk').click();
  await page.getByLabel('Nama', { exact: true }).fill('Kopi Uji Varian');
  await page.getByLabel('Harga jual').fill('24000');
  await page.getByLabel('Harga modal').fill('9000');
  await page.getByText(/^Untung Rp 15.000 per pcs/).waitFor();
  await button('Tambah varian').click();
  await page.getByLabel('Nama varian 1').fill('Ukuran');
  await page.getByLabel('Pilihan 1 Ukuran').fill('Besar');
  await page.getByLabel('Tambahan harga Besar').fill('6000');
  await shot('produk-isi');
  await button('Simpan').click();
  const made = await until('produk', async () =>
    (await allDocs('products')).find((p) => p.name === 'Kopi Uji Varian'),
  );
  assert.equal(made.sku, 'KUV0001');
  assert.deepEqual(made.variants[0].options, [{ name: 'Besar', price: 6000 }]);
  await page.getByLabel('Cari produk').fill('kopi uji');
  await button('Hapus Kopi Uji Varian').click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Hapus' })
    .click();
  await until(
    'hapus produk',
    async () =>
      !(await allDocs('products')).some((p) => p.name === 'Kopi Uji Varian'),
  );
});

await step('harga ojek online', async () => {
  await go('/admin/online-prices');
  await pick('Outlet', /Pusat/);
  await page.getByText('Harga khusus', { exact: true }).waitFor();
  await shot('harga-gofood');
  await fits();
  await page.getByRole('tab', { name: 'ShopeeFood' }).click();
  await page.getByRole('switch', { name: 'Jual di ShopeeFood' }).click();
  await page.getByLabel('Komisi aplikasi').fill('20');
  await button('Atur sekaligus').click();
  await page.getByLabel('Besar perubahan', { exact: true }).fill('25');
  await shot('atur-sekaligus');
  await button('Terapkan', dialog()).click();
  await dialog().waitFor({ state: 'hidden' });
  await page.getByLabel('Harga Americano', { exact: true }).fill('20000');
  await page.getByRole('switch', { name: 'Jual Cookies Cokelat' }).click();
  // Berpindah aplikasi tidak menghilangkan perubahan yang belum disimpan.
  await page.getByRole('tab', { name: 'GoFood' }).click();
  await page.getByRole('tab', { name: 'ShopeeFood' }).click();
  await shot('harga-shopeefood');
  await button('Simpan').click();
  await page.getByText('Harga ojek online tersimpan.').waitFor();
  const outlet = await until('harga aplikasi', async () => {
    const o = await row('outlets', 'pusat');
    return o.channels.shopeefood?.items && o;
  });
  const { items, ...setting } = outlet.channels.shopeefood;
  assert.deepEqual(setting, { enabled: true, markup: 0, commission: 20 });
  const own = (id) => items.find((item) => item.id === id);
  assert.equal(own('americano').price, 20000);
  assert.equal(own('latte').price, 27500);
  assert.equal(own('cookies').off, true);
  // Harga aplikasi lain tidak tersentuh.
  assert.equal(outlet.channels.gofood.items[0].price, 28000);
});

await step('laporan pajak, ojek online, dan promo', async () => {
  const tab = (name) => page.getByRole('tab', { name }).click();
  const title = (name) => page.getByRole('heading', { name }).waitFor();
  await go('/admin/reports');
  await page.locator('.recharts-area-curve').first().waitFor();
  await shot('laporan-penjualan');
  await tab('Pajak');
  await title('Ringkasan tarif');
  await page.locator('.recharts-area-curve').first().waitFor();
  await shot('laporan-pajak');
  await fits();
  await tab('Ojek online');
  await title('Pencairan per hari');
  await shot('laporan-ojek');
  await fits();
  await tab('Promo');
  await title('Jenis potongan');
  await shot('laporan-promo');
  await fits();
});

await step('analisa laporan', async () => {
  // Tautan lama dari sebelum analisa punya halaman sendiri.
  await go('/admin/reports?tab=menu');
  await page.waitForURL(/\/admin\/analysis\?tab=produk/);
  await page.getByText('Peta menu').waitFor();
  await page.locator('.recharts-scatter-symbol').first().waitFor();
  await page.getByText('Sering dibeli bersama').first().waitFor();
  await shot('analisa-produk');
  await fits();
  const tab = (name) => page.getByRole('tab', { name }).click();
  await tab('Waktu ramai');
  await page
    .getByRole('heading', { name: 'Waktu teramai tiap menu' })
    .waitFor();
  await page
    .getByRole('group', { name: 'Yang dihitung' })
    .getByRole('button', { name: 'Porsi' })
    .click();
  await page.getByRole('heading', { name: 'Porsi terjual per jam' }).waitFor();
  await shot('analisa-waktu');
  await fits();
  await tab('Outlet');
  await page.getByRole('heading', { name: 'Kinerja tiap outlet' }).waitFor();
  await shot('analisa-outlet');
  await fits();
  await tab('Perputaran stok');
  await page.getByRole('heading', { name: 'Perputaran tiap barang' }).waitFor();
  await shot('analisa-stok');
  await fits();
  await tab('Kasir');
  await page.getByText('Penjualan per kasir').waitFor();
  await shot('analisa-kasir');
  await fits();
});

await step('daftar belanja', async () => {
  await go('/admin/inventory?tab=belanja');
  await page.getByText('Semua barang', { exact: true }).click();
  const amount = page.getByRole('textbox', { name: /^Jumlah/ }).first();
  await amount.fill('12');
  await page.getByRole('button', { name: 'Kirim lewat WhatsApp' }).waitFor();
  assert.ok(
    await page.getByRole('button', { name: 'Salin daftar' }).isEnabled(),
  );
  await shot('belanja');
  await fits();
});

await step('bahan dan resep', async () => {
  await go('/admin/ingredients');
  await page.getByText('Susu segar').waitFor();
  await shot('bahan');
  await fits();
  await button('Catat Susu segar masuk').click();
  await button('Tambah karton', dialog()).click();
  await shot('bahan-masuk');
  await button('Simpan', dialog()).click();
  await until('bahan masuk', async () =>
    (await allDocs('ingredient_moves')).some(
      (move) =>
        move.kind === 'masuk' &&
        move.ingredient_id === 'susu' &&
        move.quantity === 2000,
    ),
  );
  await page.getByRole('tab', { name: 'Resep' }).click();
  await shot('resep');
  await page.getByRole('button', { name: /Es Teh Manis/ }).click();
  await dialog().getByRole('combobox', { name: 'Bahan' }).click();
  await page.getByRole('option', { name: 'Teh celup' }).click();
  await dialog()
    .getByRole('textbox', { name: 'Takaran Teh celup' })
    .fill('1,5');
  await shot('resep-isi');
  await button('Simpan resep', dialog()).click();
  // Satu kotak 100 celup Rp 30.000, jadi 1,5 celup bernilai Rp 450.
  await until('resep', async () => {
    const recipe = await row('recipes', 'esteh');
    const product = await row('products', 'esteh');
    return recipe?.items[0].quantity === 1.5 && product?.hpp === 450;
  });
  await page.getByRole('tab', { name: 'Catatan' }).click();
  await page.getByText(/^Kurang 800/).waitFor();
  await shot('bahan-catatan');
  await fits();
});

await step('metode pembayaran', async () => {
  await go('/admin/settings?tab=pembayaran');
  await page.getByRole('button', { name: 'Tambah', exact: true }).click();
  await page.getByRole('button', { name: 'E-wallet' }).click();
  await page.getByRole('button', { name: 'DANA', exact: true }).click();
  await page.getByLabel('Nomor HP').fill('081200000009');
  await shot('metode-isi');
  await button('Simpan').last().click();
  const method = await until('metode', async () =>
    (await allDocs('payment_methods')).find((m) => m.name === 'DANA'),
  );
  assert.equal(method.account_number, '081200000009');
  await shot('metode');
});

await step('geser urutan dan nomor WhatsApp self order', async () => {
  await go('/admin/settings?tab=pembayaran');
  const rows = page.locator('[data-urut]');
  const names = () => rows.locator('p.font-semibold').allTextContents();
  await rows.nth(1).waitFor();
  const before = await names();
  const from = await rows
    .nth(0)
    .locator('[aria-hidden=true]')
    .first()
    .boundingBox();
  const to = await rows.nth(1).boundingBox();
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  await until('urutan metode', async () => (await names())[1] === before[0]);
  await go('/admin/self-order/settings');
  await page.getByRole('radio', { name: 'Boleh diisi' }).click();
  await until('pilihan nomor', async () =>
    (await allDocs('outlets')).some((o) => o.ask_whatsapp === 'opsional'),
  );
  await shot('self-order-nomor');
});

await step('info toko', async () => {
  await go('/admin/settings?tab=toko');
  await page.getByLabel('Telepon atau WhatsApp').fill('081234567890123');
  await page
    .getByLabel('Instagram')
    .fill('https://www.instagram.com/Moora.Coffee/');
  await button('Simpan').click();
  await until('telepon', async () =>
    (await allDocs('store_settings')).some(
      (s) => s.phone === '081234567890123' && s.instagram === 'moora.coffee',
    ),
  );
  await shot('info-toko');
});

await step('label barcode', async () => {
  await go('/admin/barcode');
  await page.getByLabel('Cari barang').fill('air mineral');
  await page
    .getByRole('button', { name: /^Tambah Air Mineral/ })
    .first()
    .click();
  await page
    .getByLabel('Jumlah Air Mineral 600 ml', { exact: true })
    .fill('12');
  await button('Cetak 12 label').waitFor();
  await shot('barcode');
});

await step('target penjualan', async () => {
  await go('/admin');
  await button('Atur target').click();
  await dialog().getByLabel('Moora Coffee Pusat').fill('5000000');
  await shot('target-isi');
  await button('Simpan', dialog()).click();
  await page.getByRole('heading', { name: /^Target / }).waitFor();
  await until(
    'target',
    async () => (await row('outlets', 'pusat'))?.sales_target === 5_000_000,
  );
  await page.getByRole('button', { name: 'Per hari' }).click();
  await shot('target-kalender');
  await page.keyboard.press('Escape');
});

await step('beranda', async () => {
  await go('/admin');
  await page
    .getByRole('navigation', { name: 'Akses cepat' })
    .getByRole('link', { name: 'Kasir' })
    .waitFor();
  await button('30 hari').click();
  await shot('beranda');
  await page
    .getByRole('link', { name: /Lunas/ })
    .first()
    .scrollIntoViewIfNeeded();
  await shot('beranda-terbaru');
});

await step('laporan dan Excel', async () => {
  await go('/admin/reports');
  await button('30 hari').click();
  await page.getByText('Laba bersih').first().waitFor();
  await shot('laporan');
  await page
    .getByRole('group', { name: 'Isi grafik' })
    .getByRole('button', { name: 'Kategori' })
    .click();
  await button('Grafik garis').first().click();
  await page.getByText('Lima kategori teratas').waitFor();
  await shot('laporan-garis');
  await button('Lihat sebagai tabel').first().click();
  await page.getByRole('table').first().waitFor();
  await shot('laporan-tabel');
  await page.getByRole('heading', { name: 'Laba rugi' }).waitFor();
  await button('Cetak atau bagikan').click();
  await dialog()
    .locator('svg[aria-label="Lima kategori teratas"]')
    .scrollIntoViewIfNeeded();
  await shot('laporan-kertas');
  await page.getByText('Ubah pesan WhatsApp').click();
  await page
    .getByLabel('Pesan WhatsApp', { exact: true })
    .fill('Laporan untuk pemilik');
  const file = page.waitForEvent('download');
  await button('Simpan Excel').click();
  assert.match(
    (await file).suggestedFilename(),
    /^Laporan penjualan .*\.xlsx$/,
  );
  await shot('laporan-cetak');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Stok', exact: true }).click();
  await page.getByText('Semua barang').waitFor();
  await shot('laporan-stok');
});

await step('voucher, pengeluaran, dan riwayat', async () => {
  await go('/admin/vouchers');
  await button('Buat voucher').click();
  await page.getByRole('textbox', { name: 'Kode', exact: true }).fill('uji10');
  await page.getByLabel('Potongan', { exact: true }).fill('10');
  await button(/^Berlaku sampai/).click();
  await button('Berikutnya').click();
  await page.locator('[data-day$="-15"]').click();
  await page.getByRole('switch', { name: 'Tampilkan di self order' }).click();
  await button('Simpan').click();
  const voucher = await until('voucher', async () =>
    (await allDocs('vouchers')).find((v) => v.code === 'UJI10'),
  );
  assert.equal(voucher.show_in_customer_app, true);
  assert.match(voucher.valid_until, /-15T23:59:59\+07:00$/);
  await shot('voucher');
  await go('/admin/expenses');
  await button('Catat pengeluaran').click();
  await page.getByLabel('Untuk apa').fill('Beli es batu');
  await page.getByLabel('Jumlah (Rp)').fill('35000');
  await shot('pengeluaran-isi');
  await button('Simpan').click();
  const spent = await until('pengeluaran', async () =>
    (await allDocs('expenses')).find((e) => e.title === 'Beli es batu'),
  );
  assert.equal(spent.amount, 35000);
  await shot('pengeluaran');
  await go('/admin/history');
  await page
    .getByRole('button', { name: /^Lihat / })
    .first()
    .click();
  await button('Struk dan cetak').waitFor();
  await shot('riwayat');
  await page.keyboard.press('Escape');
});

await step('harga terjadwal berlaku di kasir', async () => {
  await go('/admin/price-rules');
  await button('Buat harga terjadwal').click();
  await page.getByLabel('Nama', { exact: true }).fill('Jam tenang');
  await page.getByLabel('Besar potongan (%)').fill('50');
  await dialog().getByRole('textbox', { name: 'Cari produk' }).fill('es teh');
  await page.getByRole('checkbox', { name: /Es Teh/ }).click();
  await shot('harga-terjadwal-isi');
  await button('Simpan', dialog()).click();
  await page.getByText('Sedang berlaku').waitFor();
  await shot('harga-terjadwal');
  await go('/admin/cashier');
  const tile = page.locator('[data-product="esteh"]');
  await tile.getByText('Rp 4.000').waitFor();
  await tile.getByText('Rp 8.000').waitFor();
  await shot('harga-terjadwal-kasir');
});

await step('mutasi antar outlet', async () => {
  const stock = async (outlet) =>
    (await row('outlet_products', `${outlet}_esteh`)).stock;
  const before = [await stock('pusat'), await stock('gerobak')];
  await go('/admin/inventory?tab=mutasi');
  await button('Pindahkan stok').click();
  await pick('Outlet asal', /Pusat/);
  await pick('Outlet tujuan', /Gerobak/);
  await dialog().getByRole('textbox').first().fill('es teh');
  await dialog().getByText('Es Teh Manis').first().click();
  await shot('mutasi-isi');
  await button('Pindahkan', dialog()).click();
  await until(
    'mutasi',
    async () =>
      (await stock('pusat')) === before[0] - 1 &&
      (await stock('gerobak')) === before[1] + 1,
  );
  await shot('mutasi');
});

await step('piutang dicicil sampai lunas', async () => {
  await go('/admin/receivables');
  await button('Catat piutang').click();
  await page.getByLabel('Nama pelanggan').fill('Warung Bu Tini');
  await page.getByLabel('Jumlah (Rp)').fill('50000');
  await pick('Outlet', /Pusat/);
  await shot('piutang-isi');
  await button('Simpan', dialog()).click();
  await button(/Warung Bu Tini/).click();
  const pay = async (amount) => {
    await page.getByLabel('Diterima (Rp)').fill(amount);
    await button('Terima pembayaran').click();
  };
  await pay('60000');
  await page.getByText('Jumlah bayar melebihi sisa tagihan.').waitFor();
  await pay('20000');
  await page.getByText('Pembayaran dicatat.').waitFor();
  await shot('piutang-cicil');
  await pay('30000');
  const paid = await until('piutang', async () => {
    const [found] = await allDocs('receivables');
    return found?.payments?.length === 2 && found;
  });
  assert.equal(
    paid.payments.reduce((n, p) => n + p.amount, 0),
    50_000,
  );
  await shot('piutang-lunas');
});

await step('karyawan, absensi, dan gaji', async () => {
  await go('/admin/staff?tab=karyawan');
  await button('Tambah karyawan').click();
  await page.getByLabel('Nama', { exact: true }).fill('Ani');
  await page.getByLabel('Jabatan').fill('Barista');
  await pick('Outlet', /Pusat/);
  await page.getByLabel('Gaji pokok (Rp)').fill('75000');
  await page.getByLabel('Uang makan per hari (Rp)').fill('10000');
  await button('Simpan', dialog()).click();
  await page.getByText('PIN harus 6 angka.').first().waitFor();
  await page.getByLabel('PIN (6 angka)').fill('582914');
  await shot('karyawan-isi');
  await button('Simpan', dialog()).click();
  await page.getByRole('heading', { name: 'Ani' }).waitFor();
  await page.getByRole('tab', { name: 'Absensi' }).click();
  const type = async (pin) => {
    for (const digit of pin) await button(digit, dialog()).click();
  };
  const context = page.context();
  await context.grantPermissions(['geolocation', 'camera']);
  // Di luar outlet: papan PIN tidak muncul sama sekali.
  await context.setGeolocation({ latitude: -6.2, longitude: 106.8 });
  await button('Masuk', page.locator('#main-content')).click();
  await dialog()
    .getByText(/Absen hanya bisa dalam jarak 150 m/)
    .waitFor();
  await shot('absen-jauh');
  const [place] = (await allDocs('outlets')).filter((o) =>
    /Pusat/.test(o.name),
  );
  await context.setGeolocation({
    latitude: place.latitude,
    longitude: place.longitude,
  });
  await button('Coba lagi', dialog()).click();
  await dialog().getByText('Di dalam jarak outlet').waitFor();
  await page.waitForTimeout(800);
  await type('582915');
  await dialog().getByText('PIN salah.').waitFor();
  assert.equal((await allDocs('attendances')).length, 0);
  await shot('absen-pin');
  await type('582914');
  await page.getByText(/^Masuk \d\d/).waitFor();
  const [came] = await allDocs('attendances');
  assert.equal(came.by, 'Ani');
  await shot('absensi');
  await button('Pulang', page.locator('#main-content')).click();
  await dialog().getByText('Di dalam jarak outlet').waitFor();
  await page.waitForTimeout(800);
  await type('582914');
  await page.getByText(/, pulang \d\d/).waitFor();
  await button('Bukti dan koreksi Ani').click();
  await dialog().getByAltText('Foto absen pulang').waitFor();
  await shot('absen-bukti');
  await page.getByLabel('Jam pulang').fill('23.59');
  await page.getByLabel('Alasan koreksi').fill('Lupa absen pulang');
  await button('Simpan koreksi').click();
  await page.getByText(/^Dikoreksi oleh/).waitFor();
  const [fixed] = await allDocs('attendances');
  assert.equal(fixed.fixes.length, 1);
  await page.getByRole('tab', { name: 'Gaji & Komisi' }).click();
  await page.getByText('Rp 85.000').first().waitFor();
  await shot('gaji');
  await button('Bayar gaji').click();
  await button('Catat pembayaran').click();
  const spent = await until('gaji', async () =>
    (await allDocs('expenses')).find((e) => e.id.startsWith('gaji_')),
  );
  assert.equal(spent.amount, 85_000);
  await page.getByText('Sudah dibayar').waitFor();
});

await step('tagihan rutin', async () => {
  await go('/admin/bills');
  await button('Tambah tagihan').click();
  await page.getByLabel('Nama tagihan').fill('Sewa ruko');
  await page.getByLabel('Jumlah (Rp)').fill('2500000');
  await shot('tagihan-isi');
  await button('Simpan', dialog()).click();
  await button('Catat bayar').click();
  await button('Catat bayar', dialog()).click();
  const spent = await until('tagihan', async () =>
    (await allDocs('expenses')).find((e) => e.id.startsWith('tagihan_')),
  );
  assert.equal(spent.amount, 2_500_000);
  const [bill] = await allDocs('recurring_bills');
  assert.ok(bill.next_date > spent.date);
  await shot('tagihan');
});

await step('tampilan struk', async () => {
  await go('/admin/settings?tab=struk');
  await page.getByRole('radio', { name: '80 mm' }).click();
  await page.getByRole('radio', { name: 'Minimarket' }).click();
  await page
    .getByLabel('Teks 1', { exact: true })
    .fill('Terima kasih, ditunggu lagi');
  await page
    .getByRole('region', { name: 'Pratinjau struk' })
    .getByText('Terima kasih, ditunggu lagi')
    .waitFor();
  await shot('struk');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await until('struk', async () =>
    JSON.stringify(await allDocs('store_settings')).includes('ditunggu lagi'),
  );
  await page.reload();
  await page.getByRole('radio', { name: '80 mm', checked: true }).waitFor();
});

await step('produk dari Excel dan cadangan', async () => {
  await go('/admin/settings?tab=data');
  const csv =
    'Nama Produk,Kategori,Harga Jual,HPP,Stok,Satuan\nTeh Impor,Non Kopi,"12.000",4000,30,cup\nSalah Harga,Kopi,mahal,,,\n';
  await page
    .locator('input[accept*=".csv"]:enabled')
    .waitFor({ state: 'attached' });
  await page.locator('input[accept*=".csv"]:enabled').setInputFiles({
    name: 'produk.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await page.getByText(/Salah Harga.*tidak terbaca/).waitFor();
  await shot('impor-produk');
  await button('Simpan 1 produk').click();
  const added = await until('produk impor', async () =>
    (await allDocs('products')).find((p) => p.name === 'Teh Impor'),
  );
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

await step('tombol pasang web', async () => {
  await go('/admin/settings?tab=tentang');
  const card = page.getByRole('region', { name: 'Pasang Moora POS' });
  assert.equal(await card.count(), 0, 'tanpa tawaran browser tidak tampil');
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = async () => undefined;
    offer.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(offer);
  });
  await card.waitFor();
  await shot('pasang-web');
  await button('Pasang di perangkat ini').click();
  await card.waitFor({ state: 'detached' });
});

await browser.close();
report(errors);
