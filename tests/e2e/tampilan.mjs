/** Semua menu di mode gelap dan di layar komputer, lalu peta sungguhan di tema terang dan gelap. */
import { launch, open, report, PC, PONSEL, TABLET } from './bantu.mjs';
import { ALL, tour } from './keliling.mjs';

const MAP = /^https:\/\/([\w-]+\.)*(openfreemap\.org|cartocdn\.com)\//;
const browser = await launch();
const problems = [];

/** Peta memakai internet, jadi hanya di sini layanan luar boleh dihubungi. */
async function map(dark) {
  const prefix = `peta-${dark ? 'gelap' : 'terang'}`;
  const { page, errors, shot, go, context } = await open(browser, 'admin', {
    viewport: TABLET,
    prefix,
    dark,
    allow: MAP,
  });
  await go('/admin/outlets');
  await page.getByText('Peta', { exact: true }).click();
  await page.locator('.moora-map canvas').waitFor();
  await page.waitForTimeout(8000);
  if (await page.getByText('Peta belum bisa dimuat').count())
    errors.push('peta tidak tampil');
  await shot('outlet');
  await context.close();
  problems.push(...errors.map((error) => `[${prefix}] ${error}`));
}

try {
  await Promise.all([
    tour(browser, problems, 'admin', ALL, {
      viewport: TABLET,
      prefix: 'gelap-tablet',
      dark: true,
    }),
    tour(browser, problems, 'admin', ALL, { viewport: PC, prefix: 'pc' }),
  ]);
  await Promise.all([
    tour(browser, problems, 'admin', ALL, {
      viewport: PONSEL,
      prefix: 'gelap-ponsel',
      dark: true,
    }),
    tour(
      browser,
      problems,
      'admin',
      ['/admin', '/admin/cashier', '/admin/reports', '/admin/outlets'],
      { viewport: PC, prefix: 'gelap-pc', dark: true },
    ),
  ]);
  await map(false);
  await map(true);
} finally {
  await browser.close();
}
report(problems);
