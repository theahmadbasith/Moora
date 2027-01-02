/** Alat bersama untuk uji layar. Hanya berjalan dengan emulator. */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

export const BASE = 'http://127.0.0.1:8080';
export const TABLET = { width: 1280, height: 800 };
export const TEGAK = { width: 800, height: 1280 };
export const PONSEL = { width: 390, height: 844 };
export const PC = { width: 1600, height: 900 };
const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-moora/databases/(default)/documents`;
const OUT = 'hasil-e2e';
mkdirSync(OUT, { recursive: true });

// Gambar dan layanan luar sengaja tidak dihubungi.
const LOCAL = /^(https?:\/\/(127\.0\.0\.1|localhost)|data:|blob:)/;
const NOISE =
  /ERR_FAILED|ERR_BLOCKED|Failed to load resource|net::|Download the React DevTools|WebChannelConnection|Could not reach Cloud Firestore|future flag/i;

const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
/** Aturan aksesibilitas WCAG A dan AA pada layar yang sedang tampil. */
async function accessibility(page) {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(
      // Isi banner adalah rancangan pengguna, dan kabar singkat dipotret saat masih memudar.
      { exclude: ['[data-motion]', '[data-sonner-toaster]'] },
      {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        resultTypes: ['violations'],
        // Masih percobaan di axe: menganggap harga di kartu menu bagian dari nama tombolnya.
        rules: { 'label-content-name-mismatch': { enabled: false } },
      },
    );
    return violations.flatMap(({ id, nodes }) =>
      nodes.map(({ target, html, any }) => {
        const data = any.find((check) => check.id === 'color-contrast')?.data;
        const ratio = data
          ? ` ${data.fgColor} di ${data.bgColor} = ${data.contrastRatio}`
          : '';
        return `${id}${ratio}: ${target.join(' ')} ${html.slice(0, 120)}`;
      }),
    );
  });
}

export const launch = () =>
  chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  });

export async function open(
  browser,
  username,
  { viewport = TABLET, prefix = username, dark = false, allow = null } = {},
) {
  const context = await browser.newContext({
    viewport,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    hasTouch: true,
  });
  await context.route(
    (url) => !LOCAL.test(url.href) && !allow?.test(url.href),
    (route) => route.abort(),
  );
  if (dark)
    await context.addInitScript(() =>
      localStorage.setItem(
        'moora-config',
        JSON.stringify({
          ...JSON.parse(localStorage.getItem('moora-config') || '{}'),
          theme: 'dark',
        }),
      ),
    );
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.MOORA_TUNGGU) || 40_000);
  // Muatan pertama server pengembangan bisa lama di komputer yang lambat.
  page.setDefaultNavigationTimeout(90_000);
  const errors = [];
  page.on('pageerror', (e) =>
    errors.push(`${new URL(page.url()).pathname}: ${e.message}`),
  );
  page.on('console', (m) => {
    if (m.type() === 'error' && !NOISE.test(m.text()))
      errors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, 300)}`);
  });
  const shot = async (name) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${prefix}-${name}.png` });
    for (const problem of await accessibility(page))
      errors.push(`aksesibilitas ${name}: ${problem}`);
  };
  /** Halaman tidak boleh melebar melewati layar. */
  const fits = async () => {
    const over = await page.evaluate(() =>
      Math.max(
        ...[document.documentElement, document.querySelector('.app-main')]
          .filter(Boolean)
          .map((el) => el.scrollWidth - el.clientWidth),
      ),
    );
    if (over > 1)
      errors.push(
        `${new URL(page.url()).pathname}: melebar ${over}px pada ${viewport.width}px`,
      );
  };
  const go = async (path) => {
    await page.goto(BASE + path);
    await page.waitForTimeout(1200);
  };
  if (username) {
    await page.goto(`${BASE}/login`);
    await page.locator('#boot').waitFor({ state: 'detached' });
    await page.locator('#login-username').fill(username);
    await page
      .locator('#login-password')
      .fill(/^(owner|admin)$/.test(username) ? 'password8' : PIN);
    await page.locator('.login-submit').click();
    await page.waitForURL(/\/admin/);
  }
  return { page, context, errors, shot, fits, go };
}

/** PIN akun kasir dan dapur di data contoh. */
export const PIN = '493817';

/** Meniru scanner yang bekerja sebagai keyboard. */
export async function scan(page, code) {
  await page.keyboard.type(code, { delay: 4 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
}

const plain = (v) =>
  'integerValue' in v
    ? Number(v.integerValue)
    : 'doubleValue' in v
      ? v.doubleValue
      : 'mapValue' in v
        ? fields(v.mapValue.fields)
        : 'arrayValue' in v
          ? (v.arrayValue.values ?? []).map(plain)
          : 'nullValue' in v
            ? null
            : Object.values(v)[0];
const fields = (f = {}) =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, plain(v)]));
/** Isi koleksi langsung dari emulator, melewati aplikasi. */
export async function allDocs(collection) {
  const response = await fetch(`${FIRESTORE}/${collection}?pageSize=300`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return ((await response.json()).documents ?? []).map((d) => ({
    ...fields(d.fields),
    id: d.name.split('/').at(-1),
  }));
}

/** `MOORA_LANGKAH='banner|voucher'` hanya menjalankan langkah yang namanya cocok. */
const CHOSEN = new RegExp(process.env.MOORA_LANGKAH || '', 'i');
export const chosen = (name) => CHOSEN.test(name);

export function report(errors) {
  if (!errors.length) return;
  console.error(
    `\n${errors.length} masalah:\n- ${[...new Set(errors)].join('\n- ')}`,
  );
  process.exitCode = 1;
}

/** Mengubah satu angka langsung di database, seolah-olah admin mengubahnya dari perangkat lain. Null mengosongkannya. */
export async function setNumber(path, field, value) {
  const res = await fetch(
    `${FIRESTORE}/${path}?updateMask.fieldPaths=${field}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer owner',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          [field]:
            value === null
              ? { nullValue: null }
              : { integerValue: String(value) },
        },
      }),
    },
  );
  if (!res.ok) throw new Error(`${path}: ${await res.text()}`);
}
