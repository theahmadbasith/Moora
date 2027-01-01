/**
 * Memindahkan data toko tunggal yang lama ke outlet pertama Moora.
 *
 *   npm run data:migrate                                  memeriksa saja, tidak mengubah apa pun
 *   npm run data:migrate -- --backup                      menyimpan cadangan lengkap ke .backup/
 *   npm run data:migrate -- --apply --brand=Nama --outlet=Nama --code=KODE
 *                                                         mencadangkan, lalu memindahkan
 *
 * Aman diulang: dokumen yang sudah punya outlet dilewati. Tidak ada dokumen yang dihapus.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { loadEnv } from 'vite';

const option = (name) =>
  process.argv
    .find((a) => a.startsWith(`--${name}=`))
    ?.slice(name.length + 3)
    .trim();
const apply = process.argv.includes('--apply');
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const key = emulator
  ? null
  : loadEnv('production', process.cwd(), '').FIREBASE_SERVICE_ACCOUNT ||
    stop('FIREBASE_SERVICE_ACCOUNT belum ada di .env.');
const db = getFirestore(
  initializeApp(
    key
      ? { credential: cert(JSON.parse(key)) }
      : { projectId: process.env.GCLOUD_PROJECT },
  ),
);

const data = {};
for (const ref of await db.listCollections())
  data[ref.id] = (await ref.get()).docs.map((d) => ({
    ref: d.ref,
    id: d.id,
    data: d.data(),
  }));
const rows = (name) => data[name] ?? [];

if (apply || process.argv.includes('--backup')) {
  mkdirSync('.backup', { recursive: true });
  const file = `.backup/firestore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const dump = Object.fromEntries(
    Object.entries(data).map(([name, docs]) => [
      name,
      Object.fromEntries(docs.map((d) => [d.id, d.data])),
    ]),
  );
  writeFileSync(file, JSON.stringify(dump, null, 1), { mode: 0o600 });
  console.log(
    `Cadangan: ${file} (${Object.values(data).reduce((n, d) => n + d.length, 0)} dokumen)\n`,
  );
}

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
const jakarta = (value) =>
  day.format(value instanceof Timestamp ? value.toDate() : new Date(value));
const store = rows('store_settings')[0]?.data ?? {};
const now = new Date().toISOString();
const writes = [];
const put = (ref, patch) => writes.push([ref, patch]);

// Merek dan outlet pertama
let brand = rows('brands')[0];
let outlet = rows('outlets')[0];
if (rows('outlets').length > 1 && !option('outlet-id'))
  stop(
    'Sudah ada lebih dari satu outlet. Tentukan tujuannya dengan --outlet-id=ID.',
  );
if (option('outlet-id'))
  outlet =
    rows('outlets').find((o) => o.id === option('outlet-id')) ??
    stop('Outlet tujuan tidak ditemukan.');
const brandName = option('brand') || store.store_name || 'Moora';
const outletName = option('outlet') || store.store_name || 'Outlet 1';
const code =
  (option('code') || 'M1')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8) || stop('Kode outlet tidak valid.');
if (!brand) {
  brand = { ref: db.collection('brands').doc(), data: {} };
  put(brand.ref, {
    id: brand.ref.id,
    name: brandName,
    color: '#0983FC',
    is_active: true,
    created_at: now,
  });
}
if (!outlet) {
  const ref = db.collection('outlets').doc();
  const qris = rows('payment_methods').find((p) => p.data.qris_string)?.data;
  outlet = { ref, data: {} };
  put(ref, {
    id: ref.id,
    brand_id: brand.ref.id,
    name: outletName,
    code,
    address: store.address ?? '',
    phone: store.phone ?? '',
    is_active: true,
    qris_string: qris?.qris_string ?? '',
    qris_account_name: qris?.account_name ?? '',
    qris_provider: 'manual',
    created_at: now,
    updated_at: now,
    kitchen_enabled: store.enable_kitchen === true,
    self_order_enabled: !!store.customer_url,
    self_order_open: true,
    tables: store.tables ?? [],
    table_areas: store.table_areas ?? [],
    delivery_mode: store.delivery_mode === 'ambil' ? 'ambil' : 'diantar',
    split_bill_enabled: store.enable_split_bill !== false,
    self_order_theme: store.self_order_theme || 'standar',
  });
}
const outletId = outlet.ref.id;

// Transaksi: isi pesanan disatukan ke dokumennya, lalu ringkasan harian dihitung.
const lines = Map.groupBy(rows('transaction_items'), (i) =>
  String(i.data.transaction_id),
);
const tracked = new Map(
  rows('products').map((p) => [
    String(p.data.id ?? p.id),
    p.data.track_stock !== false,
  ]),
);
const stats = new Map();
let orders = 0;
for (const { ref, id, data: t } of rows('transactions')) {
  if (t.outlet_id && t.revision) continue;
  orders++;
  const items = (
    t.items ??
    (lines.get(String(t.id ?? id)) ?? lines.get(id) ?? []).map((l) => l.data)
  ).map((i) => ({
    product_id: String(i.product_id),
    product_name: i.product_name ?? '',
    quantity: Number(i.quantity) || 0,
    price: Number(i.price) || 0,
    hpp: Number(i.hpp) || 0,
    subtotal: Number(i.subtotal) || 0,
    discount_type: i.discount_type ?? null,
    discount_value: Number(i.discount_value) || 0,
    discount_amount: Number(i.discount_amount) || 0,
    selected_variants: i.selected_variants ?? [],
    notes: i.notes || null,
    track_stock: tracked.get(String(i.product_id)) ?? false,
  }));
  const date = jakarta(t.date);
  const status = ['lunas', 'belum lunas', 'batal'].includes(t.status)
    ? t.status
    : 'lunas';
  put(ref, {
    id,
    outlet_id: outletId,
    outlet_name: outletName,
    business_date: date,
    revision: 1,
    status,
    items,
    whatsapp: t.whatsapp || t.customer_phone || null,
  });
  const sum = stats.get(date) ?? {
    total: 0,
    profit: 0,
    count: 0,
    void_count: 0,
  };
  if (status === 'lunas') {
    sum.total += Number(t.total) || 0;
    sum.profit += Number(t.profit) || 0;
    sum.count++;
  }
  if (status === 'batal') sum.void_count++;
  stats.set(date, sum);
}
const known = new Set(rows('daily_stats').map((d) => d.id));
for (const [date, sum] of stats) {
  const id = `${outletId}_${date}`;
  if (known.has(id))
    stop(
      `Ringkasan ${id} sudah ada tetapi transaksinya belum dipindahkan. Periksa dulu agar tidak terhitung dua kali.`,
    );
  put(db.doc(`daily_stats/${id}`), { outlet_id: outletId, date, ...sum });
}

// Katalog mengikuti merek; stok dan status jual disalin ke outlet.
const menu = new Set(rows('outlet_products').map((d) => d.id));
for (const { ref, id, data: p } of rows('products')) {
  if (!p.brand_id) put(ref, { brand_id: brand.ref.id });
  const menuId = `${outletId}_${id}`;
  if (!menu.has(menuId))
    put(db.doc(`outlet_products/${menuId}`), {
      outlet_id: outletId,
      product_id: id,
      is_active: p.is_active !== false,
      price: null,
      stock: Number(p.stock) || 0,
      min_stock: Number(p.min_stock) || 0,
    });
}
for (const name of ['expenses', 'stock_ins', 'stock_outs', 'shifts'])
  for (const d of rows(name))
    if (!d.data.outlet_id) put(d.ref, { outlet_id: outletId });
for (const d of rows('banners'))
  if (d.data.outlet_id === undefined) put(d.ref, { outlet_id: null });

const count = Object.entries(Object.groupBy(writes, ([ref]) => ref.parent.id))
  .map(([name, list]) => `  ${name}: ${list.length}`)
  .join('\n');
console.log(
  `Tujuan: ${outletName} (${code}), merek ${brandName}\nTransaksi: ${orders}, ${[...stats.values()].reduce((n, s) => n + s.count, 0)} lunas, total ${[...stats.values()].reduce((n, s) => n + s.total, 0)}\nDokumen yang ${apply ? 'ditulis' : 'akan ditulis'}:\n${count || '  tidak ada'}`,
);
if (apply) {
  // Transaksi dan ringkasannya masuk dalam satu batch agar pengulangan tidak menghitung dua kali.
  if (writes.length > 450 && orders > 400)
    stop('Transaksi terlalu banyak untuk satu batch. Pecah dulu per periode.');
  const main = writes.filter(([ref]) =>
    ['transactions', 'daily_stats', 'brands', 'outlets'].includes(
      ref.parent.id,
    ),
  );
  const rest = writes.filter((w) => !main.includes(w));
  for (const group of [
    main,
    ...Array.from({ length: Math.ceil(rest.length / 400) }, (_, i) =>
      rest.slice(i * 400, i * 400 + 400),
    ),
  ]) {
    if (!group.length) continue;
    const batch = db.batch();
    for (const [ref, patch] of group) batch.set(ref, patch, { merge: true });
    await batch.commit();
  }
  console.log('\nSelesai. Lanjutkan dengan `npm run accounts:setup`.');
} else
  console.log('\nBelum ada yang diubah. Tambahkan --apply untuk menjalankan.');
process.exit(0);
