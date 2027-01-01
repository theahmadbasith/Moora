/** Membuka setiap menu untuk tiap peran di tablet, lalu memotretnya. */
import { BASE, launch, open, report, PONSEL, TABLET, TEGAK } from './bantu.mjs';

const browser = await launch();
const problems = [];
const tour = async (username, paths, options) => {
  const { page, errors, shot, fits, go, context } = await open(browser, username, options);
  for (const path of paths) {
    await go(path);
    if (!page.url().endsWith(path)) errors.push(`${username} dialihkan dari ${path} ke ${new URL(page.url()).pathname}`);
    await fits();
    await shot(path.replace(/^\/admin\/?/, '').replace(/[/?=]+/g, '-') || 'beranda');
  }
  await context.close();
  problems.push(...errors.map(e => `[${options?.prefix ?? username}] ${e}`));
};
const ALL = ['', '/cashier', '/orders', '/kitchen', '/qris', '/shifts', '/history', '/customers', '/vouchers', '/self-order/tables', '/self-order/banners', '/self-order/settings',
  '/products', '/inventory', '/barcode', '/outlets', '/accounts', '/expenses', '/reports', '/settings',
  '/inventory?tab=opname', '/inventory?tab=supplier', ...['toko', 'fitur', 'struk', 'printer', 'pembayaran', 'data', 'tentang'].map(t => `/settings?tab=${t}`)].map(p => `/admin${p}`);

try {
  const login = await open(browser, null, { prefix: 'login' });
  await login.page.goto(`${BASE}/login`); await login.page.waitForTimeout(600); await login.shot('pembuka');
  await login.page.locator('#boot').waitFor({ state: 'detached' }); await login.shot('tablet'); await login.context.close();
  await Promise.all([
    tour('admin', ALL, { viewport: TABLET }),
    tour('kasir1', ['/admin/cashier', '/admin/orders', '/admin/shifts', '/admin/history', '/admin/customers', '/admin/qris'], { viewport: TEGAK, prefix: 'kasir-tegak' }),
    tour('dapur1', ['/admin/kitchen'], { viewport: TABLET }),
  ]);
  await Promise.all([
    tour('owner', ['/admin', '/admin/reports', '/admin/outlets', '/admin/expenses'], { viewport: TABLET }),
    tour('admin', ALL, { viewport: PONSEL, prefix: 'ponsel' }),
  ]);
} finally { await browser.close(); }
report(problems);
