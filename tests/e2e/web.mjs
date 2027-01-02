/** Memeriksa hasil build versi web: tanpa splash, pratinjau link, syarat PWA, dan tetap terbuka tanpa internet. Jalankan: npm run test:web */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8095';
mkdirSync('hasil-e2e', { recursive: true });
const server = await preview({
  preview: { host: '127.0.0.1', port: 8095, strictPort: true, open: false },
});
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
});
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'id-ID',
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  assert.equal(
    await page.locator('#boot').count(),
    0,
    'web tidak memakai splash',
  );
  await page.locator('#login-username').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'hasil-e2e/web-login.png' });

  // Aplikasi Android dan Windows memakai splash. Gambarnya diambil di awal, tengah, dan akhir animasi.
  for (const [name, viewport] of [
    ['ponsel', { width: 390, height: 844 }],
    ['tablet', { width: 1280, height: 800 }],
  ]) {
    const native = await browser.newContext({ viewport });
    // Tema oranye sudah tersimpan di tablet ini, ponselnya baru pertama kali dibuka.
    const color = name === 'tablet' ? '#c74c0a' : '#2355b8';
    await native.addInitScript(
      (splash) => {
        localStorage.setItem('moora-tema', JSON.stringify({ splash }));
        window.__TAURI_INTERNALS__ = { invoke: async () => null };
      },
      name === 'tablet' ? color : undefined,
    );
    const app = await native.newPage();
    await app.goto(`${BASE}/login`, { waitUntil: 'commit' });
    await app.locator('#boot').waitFor();
    const shown = await app
      .locator('#boot')
      .evaluate((boot) => getComputedStyle(boot).backgroundColor);
    const [r, g, b] = color.match(/\w\w/g).map((part) => parseInt(part, 16));
    assert.equal(shown, `rgb(${r}, ${g}, ${b})`);
    for (const part of ['awal', 'tengah', 'akhir']) {
      await app.waitForTimeout(part === 'awal' ? 600 : 650);
      await app.screenshot({ path: `hasil-e2e/splash-${name}-${part}.png` });
    }
    await app.locator('#boot').waitFor({ state: 'detached' });
    await native.close();
  }

  const meta = (name) =>
    page.locator(`meta[property="${name}"]`).getAttribute('content');
  const image = new URL(await meta('og:image'), BASE);
  assert(!image.href.includes('ALAMAT'), 'alamat pratinjau belum diisi');
  const og = await page.request.get(BASE + image.pathname);
  assert.equal(og.headers()['content-type'], 'image/png');
  assert(
    (await og.body()).length < 300_000,
    'WhatsApp mengabaikan gambar besar',
  );

  const manifest = await (
    await page.request.get(`${BASE}/manifest.json`)
  ).json();
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    const size = await page.evaluate(async (src) => {
      const picture = new Image();
      picture.src = src;
      await picture.decode();
      return `${picture.naturalWidth}x${picture.naturalHeight}`;
    }, icon.src);
    assert.equal(size, icon.sizes, icon.src);
  }

  /** `waitForFunction` tidak menunggu fungsi async, jadi ditanya berulang dari sini. */
  const ready = () =>
    page.evaluate(async () => {
      const list = await (await fetch('/aset.json')).json();
      const cache = await caches.open('moora-web');
      const saved = new Set(
        (await cache.keys()).map(({ url }) => new URL(url).pathname),
      );
      return ['/', ...list].every((file) => saved.has(file));
    });
  const limit = Date.now() + 60_000;
  while (!(await ready())) {
    assert(Date.now() < limit, 'berkas offline tidak selesai diunduh');
    await page.waitForTimeout(500);
  }
  // Server benar-benar dimatikan, jadi halaman hanya bisa datang dari simpanan.
  await server.close();
  await context.setOffline(true);
  await page.goto(`${BASE}/login`);
  await page.locator('#login-username').waitFor();
  await page.screenshot({ path: 'hasil-e2e/web-offline.png' });
  console.log('Versi web berhasil.');
} finally {
  await browser.close();
  await server.close().catch(() => {});
}
