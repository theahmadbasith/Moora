/** Membuka setiap menu untuk tiap peran di tablet, lalu memotretnya. */
import { BASE, launch, open, report, PONSEL, TABLET, TEGAK } from './bantu.mjs';
import { ALL, tour } from './keliling.mjs';

const browser = await launch();
const problems = [];
try {
  const login = await open(browser, null, { prefix: 'login' });
  await login.page.goto(`${BASE}/login`);
  await login.page.waitForTimeout(600);
  await login.shot('pembuka');
  await login.page.locator('#boot').waitFor({ state: 'detached' });
  await login.shot('tablet');
  await login.context.close();
  await Promise.all([
    tour(browser, problems, 'admin', ALL, { viewport: TABLET }),
    tour(
      browser,
      problems,
      'kasir1',
      [
        '/admin/cashier',
        '/admin/orders',
        '/admin/shifts',
        '/admin/history',
        '/admin/customers',
        '/admin/staff',
        '/admin/qris',
      ],
      { viewport: TEGAK, prefix: 'kasir-tegak' },
    ),
    tour(browser, problems, 'dapur1', ['/admin/kitchen'], { viewport: TABLET }),
  ]);
  await Promise.all([
    tour(
      browser,
      problems,
      'owner',
      ['/admin', '/admin/reports', '/admin/outlets', '/admin/expenses'],
      { viewport: TABLET },
    ),
    tour(browser, problems, 'admin', ALL, {
      viewport: PONSEL,
      prefix: 'ponsel',
    }),
  ]);
} finally {
  await browser.close();
}
report(problems);
