/** Membuka daftar halaman satu per satu, memeriksa lebarnya, lalu memotretnya. */
import { open } from './bantu.mjs';

export const ALL = [
  '',
  '/cashier',
  '/orders',
  '/kitchen',
  '/qris',
  '/shifts',
  '/history',
  '/customers',
  '/receivables',
  '/price-rules',
  '/vouchers',
  '/self-order/tables',
  '/self-order/banners',
  '/self-order/settings',
  '/products',
  '/inventory',
  '/barcode',
  '/outlets',
  '/accounts',
  '/expenses',
  '/bills',
  '/staff',
  '/staff?tab=karyawan',
  '/staff?tab=gaji',
  '/inventory?tab=mutasi',
  '/reports',
  '/settings',
  '/inventory?tab=opname',
  '/inventory?tab=supplier',
  '/inventory?tab=belanja',
  '/ingredients',
  '/ingredients?tab=resep',
  '/ingredients?tab=catatan',
  '/reports?tab=tax',
  '/reports?tab=online',
  '/reports?tab=promo',
  '/reports?tab=stock',
  '/online-prices',
  '/analysis',
  '/analysis?tab=produk',
  '/analysis?tab=outlet',
  '/analysis?tab=stok',
  '/analysis?tab=kasir',
  ...[
    'toko',
    'fitur',
    'struk',
    'printer',
    'pembayaran',
    'data',
    'widget',
    'tentang',
  ].map((t) => `/settings?tab=${t}`),
].map((p) => `/admin${p}`);

export async function tour(browser, problems, username, paths, options) {
  const { page, errors, shot, fits, go, context } = await open(
    browser,
    username,
    options,
  );
  for (const path of paths) {
    await go(path);
    if (!page.url().endsWith(path))
      errors.push(
        `${username} dialihkan dari ${path} ke ${new URL(page.url()).pathname}`,
      );
    await fits();
    await shot(
      path.replace(/^\/admin\/?/, '').replace(/[/?=]+/g, '-') || 'beranda',
    );
  }
  await context.close();
  problems.push(...errors.map((e) => `[${options?.prefix ?? username}] ${e}`));
}
