/** Ponsel dengan tema oranye: modal, laci menu, widget, pembaruan, dan rute. Tombol di modal tidak boleh bertumpuk. */
import { allDocs, launch, open, report, PONSEL, TABLET } from './bantu.mjs';

const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-moora/databases/(default)/documents`;
const OWNER = {
  Authorization: 'Bearer owner',
  'Content-Type': 'application/json',
};
const set = (path, fields) =>
  fetch(
    `${FIRESTORE}/${path}?${Object.keys(fields)
      .map((name) => `updateMask.fieldPaths=${name}`)
      .join('&')}`,
    { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields }) },
  );

const [store] = await allDocs('store_settings');
await set(`store_settings/${store.id}`, { theme_color: { stringValue: '25' } });
const [outlet] = await allDocs('outlets');
await set(`outlets/${outlet.id}`, {
  latitude: { doubleValue: -7.7933 },
  longitude: { doubleValue: 110.3666 },
  address: { stringValue: 'Jalan Malioboro 31, Yogyakarta' },
});

const browser = await launch();
const problems = [];

/** Dua tombol berbeda yang bidangnya saling menimpa di dalam modal yang terbuka. */
const collisions = (page) =>
  page.evaluate(() => {
    const dialog = [
      ...document.querySelectorAll('[role=dialog],[role=alertdialog]'),
    ].at(-1);
    if (!dialog) return ['modal tidak ada'];
    const frame = dialog.getBoundingClientRect();
    /** Bagian yang benar-benar terlihat. Isi yang tergulung ke balik kaki modal tidak dihitung bertumpuk. */
    const seen = (el) => {
      const r = el.getBoundingClientRect();
      const box = {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
      };
      for (let up = el.parentElement; up; up = up.parentElement) {
        if (getComputedStyle(up).overflowY !== 'visible') {
          const edge = up.getBoundingClientRect();
          box.left = Math.max(box.left, edge.left);
          box.right = Math.min(box.right, edge.right);
          box.top = Math.max(box.top, edge.top);
          box.bottom = Math.min(box.bottom, edge.bottom);
        }
        if (up === dialog) break;
      }
      return box;
    };
    const buttons = [
      ...dialog.querySelectorAll('button,a,input,[role=button]'),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 4 &&
        r.height > 4 &&
        r.bottom > frame.top &&
        r.top < frame.bottom &&
        el.checkVisibility({ opacityProperty: true })
      );
    });
    const found = [];
    for (const [i, a] of buttons.entries())
      for (const b of buttons.slice(i + 1)) {
        // Tombol hapus di dalam kotak tulisan memang berada di atas kotaknya.
        if (a.contains(b) || b.contains(a)) continue;
        if (a.matches('input') || b.matches('input')) continue;
        const [x, y] = [seen(a), seen(b)];
        const wide = Math.min(x.right, y.right) - Math.max(x.left, y.left);
        const tall = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
        if (wide > 2 && tall > 2)
          found.push(
            `"${a.ariaLabel ?? a.textContent.trim()}" menimpa "${b.ariaLabel ?? b.textContent.trim()}"`,
          );
      }
    if (frame.left < -1 || frame.right > innerWidth + 1)
      found.push(`modal keluar layar: ${frame.left} sampai ${frame.right}`);
    return found;
  });

/** Merekam letak modal tiap bingkai sejak dibuka. Modal yang melompat ke samping berarti berkedip. */
const watchJump = (page) =>
  page.evaluate(() => {
    window.__letak = [];
    const end = performance.now() + 900;
    const look = () => {
      const dialog = document.querySelector('[role=dialog]');
      // Titik tengah, karena modal di tablet memang membesar sedikit saat dibuka.
      if (dialog) {
        const r = dialog.getBoundingClientRect();
        window.__letak.push((r.left + r.right) / 2);
      }
      if (performance.now() < end) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });

async function check(session, name) {
  const { page, errors, shot } = session;
  await page.waitForTimeout(950);
  const moves = await page.evaluate(() => window.__letak);
  const shift = Math.max(...moves) - Math.min(...moves);
  if (!moves.length || shift > 2)
    errors.push(`${name}: modal bergeser ${shift}px ke samping saat dibuka`);
  for (const problem of await collisions(page))
    errors.push(`${name}: ${problem}`);
  await shot(name);
}
const close = async ({ page }) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
};

/** Geser pegangan ke bawah seperti jari. */
async function swipeClosed({ page, errors }, name) {
  const handle = page.locator('[data-sheet-handle]').last();
  if (!(await handle.count())) {
    errors.push(`${name}: tidak ada pegangan geser`);
    return close({ page });
  }
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const touch = await page.context().newCDPSession(page);
  const send = (type, at) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: at }],
    });
  await send('touchStart', y);
  for (let step = 1; step <= 12; step++) {
    await send('touchMove', y + step * 30);
    await page.waitForTimeout(16);
  }
  await send('touchEnd');
  await page.waitForTimeout(700);
  if (await page.locator('[role=dialog]').count()) {
    errors.push(`${name}: tidak tertutup saat digeser`);
    await close({ page });
  }
}

async function finish(session, prefix) {
  await session.context.close();
  problems.push(...session.errors.map((error) => `[${prefix}] ${error}`));
}

const drawerLeft = (page) =>
  page.evaluate(
    () => document.querySelector('#app-sidebar').getBoundingClientRect().left,
  );

/** Membuka laci sambil merekam tiap bingkai: harus mulus dari kiri, dan halaman di belakangnya diam. */
async function drawer({ page, errors }) {
  await page.evaluate(() => {
    const panel = document.querySelector('#app-sidebar');
    const list = panel.querySelector('nav');
    window.__laci = [];
    const end = performance.now() + 800;
    const look = () => {
      window.__laci.push({
        left: panel.getBoundingClientRect().left,
        list: list.scrollTop,
        page: document.querySelector('#main-content').getBoundingClientRect()
          .left,
        window: scrollX + document.querySelector('.app-canvas').scrollLeft,
      });
      if (performance.now() < end) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.getByRole('button', { name: 'Buka atau tutup menu' }).click();
  await page.waitForTimeout(950);
  const frames = await page.evaluate(() => window.__laci);
  const last = frames.at(-1);
  if (Math.abs(last.left) > 1)
    errors.push(`laci berhenti di ${last.left}px, bukan di tepi layar`);
  if (frames.some((f, i) => i && f.left < frames[i - 1].left - 1))
    errors.push('laci bergerak mundur saat dibuka');
  if (
    new Set(frames.map((f) => f.page)).size > 1 ||
    frames.some((f) => f.window)
  )
    errors.push('halaman ikut bergeser saat laci dibuka');
  const moving = frames.filter((f) => f.left > -300);
  if (new Set(moving.map((f) => f.list)).size > 1)
    errors.push('daftar menu melompat saat laci dibuka');
}

async function modals(prefix, viewport, dark) {
  const session = await open(browser, 'admin', { viewport, prefix, dark });
  const { page, go, shot, fits } = session;
  const phone = viewport.width < 640;
  const modal = async (path, label, name) => {
    await go(path);
    await watchJump(page);
    await page.getByRole('button', { name: label }).first().click();
    await page.locator('[role=dialog]').waitFor();
    await check(session, name);
    if (phone) await swipeClosed(session, name);
    else await close(session);
  };
  await go('/admin');
  await shot('beranda');
  if (phone) {
    await drawer(session);
    await shot('laci-menu');
    await close(session);
    // Laci dibuka tutup cepat berkali-kali seperti jari yang tidak sabar.
    for (let i = 0; i < 4; i++) {
      await page.getByRole('button', { name: 'Buka atau tutup menu' }).click();
      await page.waitForTimeout(90);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(90);
    }
    await page.waitForTimeout(500);
    if ((await drawerLeft(page)) > -200)
      session.errors.push('laci menu tertinggal terbuka');
  }
  await modal('/admin/vouchers', 'Buat voucher', 'voucher');
  await modal('/admin/products', /Tambah produk|Produk baru/, 'produk');
  await modal('/admin/expenses', /^Catat/, 'pengeluaran');
  await modal('/admin/outlets', /^Atur /, 'outlet');
  for (const path of [
    '/admin/reports',
    '/admin/reports?tab=tax',
    '/admin/reports?tab=online',
    '/admin/online-prices',
    '/admin/analysis',
    '/admin/analysis?tab=produk',
    '/admin/analysis?tab=outlet',
    '/admin/analysis?tab=stok',
    '/admin/kitchen',
    '/admin/settings?tab=widget',
    '/admin/settings?tab=printer',
  ]) {
    await go(path);
    await page.waitForTimeout(1200);
    await fits();
    await shot(path.replace(/^\/admin\//, '').replace(/[?=]+/g, '-'));
  }
  await go('/admin/reports');
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: `hasil-e2e/${prefix}-laporan-grafik.png`,
  });
  await page
    .getByText('Dari penjualan menjadi laba')
    .scrollIntoViewIfNeeded()
    .catch(() => session.errors.push('diagram laba tidak tampil'));
  await shot('laporan-diagram');
  await finish(session, prefix);
}

/** Status bar dan navbar tiruan: laci, modal, dan isi halaman harus berhenti di antara keduanya. */
async function systemBars(prefix, viewport, bars) {
  const session = await open(browser, 'admin', { viewport, prefix });
  const { page, go, shot, fits, errors, context } = session;
  await context.addInitScript((edges) => {
    window.MooraNative = new Proxy(
      { getInsets: () => JSON.stringify(edges) },
      { get: (target, name) => target[name] ?? (() => null) },
    );
  }, bars);
  const inside = async (selector, what) => {
    const box = await page.locator(selector).last().boundingBox();
    if (!box) return errors.push(`${what} tidak tampil`);
    if (
      box.y < bars.top - 1 ||
      box.x < bars.left - 1 ||
      box.y + box.height > viewport.height - bars.bottom + 1 ||
      box.x + box.width > viewport.width - bars.right + 1
    )
      errors.push(`${what} menembus bilah perangkat: ${JSON.stringify(box)}`);
  };
  await go('/admin');
  await page.waitForTimeout(1200);
  await fits();
  await inside('#main-content', 'isi beranda');
  await shot('beranda');
  await page.getByRole('button', { name: 'Buka atau tutup menu' }).click();
  await page.waitForTimeout(600);
  await inside('#app-sidebar', 'menu samping');
  const round = await page
    .locator('#app-sidebar > .sb')
    .evaluate((el) => getComputedStyle(el).borderRadius);
  if (!/^0px \d+px \d+px 0px$/.test(round))
    errors.push(`menu samping melengkung ${round}, seharusnya hanya kanan`);
  await shot('menu');
  for (const [path, name, file] of [
    ['/admin/products', /Tambah produk|Produk baru/, 'produk'],
    ['/admin/vouchers', 'Buat voucher', 'voucher'],
    ['/admin/expenses', /^Catat/, 'pengeluaran'],
    ['/admin/outlets', /^Atur /, 'outlet'],
  ]) {
    await go(path);
    await page.getByRole('button', { name }).first().click();
    await page.getByRole('dialog').last().waitFor();
    await page.waitForTimeout(600);
    await inside('[role=dialog]', `modal ${file}`);
    await shot(file);
  }
  await finish(session, prefix);
}

/** Aplikasi Android tiruan: jembatannya mencatat panggilan dan menjawab seperti kode Kotlin. */
async function android() {
  const prefix = 'android';
  const session = await open(browser, 'admin', { viewport: PONSEL, prefix });
  const { page, go, shot, errors, context } = session;
  await context.addInitScript(() => {
    window.__panggilan = [];
    window.MooraNative = new Proxy(
      {
        call(id, method, args) {
          window.__panggilan.push([method, JSON.parse(args)]);
          const answer = {
            'update.allowed': true,
            'widget.pin': true,
            'widget.installed': { menu: 0, penjualan: 0 },
          }[method];
          setTimeout(() => window.__mooraNative(id, true, answer ?? true), 10);
        },
        getInsets: () => '{"top":28,"bottom":20,"left":0,"right":0}',
      },
      { get: (target, name) => target[name] ?? (() => null) },
    );
  });
  const version = '9.0.0';
  await context.route('https://api.github.com/**', (route) =>
    route.fulfill({
      json: {
        tag_name: `v${version}`,
        body: '- Kasir lebih cepat\n- Widget layar utama',
        assets: [
          {
            name: `moora-pos-${version}.apk`,
            size: 17_479_946,
            digest: `sha256:${'a'.repeat(64)}`,
            browser_download_url: `https://github.com/theahmadbasith/Moora/releases/download/v${version}/moora-pos-${version}.apk`,
          },
        ],
      },
    }),
  );
  const calls = (method) =>
    page.evaluate(
      (wanted) => window.__panggilan.filter(([name]) => name === wanted),
      method,
    );
  await go('/admin/settings?tab=tentang');
  await page.getByRole('button', { name: 'Periksa pembaruan' }).click();
  await page.getByText('Yang baru di 9.0.0').waitFor();
  await shot('pembaruan');
  await page.getByRole('button', { name: /Pasang sekarang/ }).click();
  await page.waitForFunction(() => window.__mooraUpdate);
  await page.evaluate(() => window.__mooraUpdate({ percent: 42 }));
  await page.waitForTimeout(600);
  if (!(await calls('update.install')).length)
    errors.push('pembaruan tidak diteruskan ke Android');

  // Ketukan pada notifikasi pembaruan membuka jendelanya lalu langsung mengunduh.
  await go('/admin/orders');
  const earlier = (await calls('update.install')).length;
  await page.evaluate(() => window.__mooraOpen('/admin?pembaruan=1'));
  await page.getByRole('dialog', { name: 'Perbarui Moora POS' }).waitFor();
  await page.waitForTimeout(900);
  if ((await calls('update.install')).length <= earlier)
    errors.push('notifikasi pembaruan tidak langsung mengunduh');
  await shot('pembaruan-dari-notifikasi');
  if (!page.url().endsWith('/admin/orders'))
    errors.push('notifikasi pembaruan memindahkan halaman');

  await go('/admin/settings?tab=widget');
  await page.getByRole('checkbox', { name: 'Laporan Bisnis' }).click();
  await page.waitForTimeout(1500);
  const saved = (await calls('widget.save')).at(-1)?.[1];
  if (!saved?.items.some((item) => item.url === '/admin/reports'))
    errors.push('pilihan widget tidak terkirim');
  if (!saved?.items.every((item) => item.icon.length > 200))
    errors.push('ikon widget kosong');
  await page
    .getByRole('button', { name: 'Pasang di layar utama' })
    .first()
    .click();
  await page.waitForTimeout(600);
  if (!(await calls('widget.pin')).length)
    errors.push('widget tidak diminta ke layar utama');
  await shot('widget');
  await page.evaluate(() => window.__mooraOpen('/admin/reports'));
  await page.waitForURL(/\/admin\/reports/);
  await finish(session, prefix);
}

/** Peta dan layanan rute sungguhan hanya diuji di tampilan.mjs; di sini jawabannya tetap. */
async function route(prefix, viewport) {
  const session = await open(browser, 'admin', { viewport, prefix });
  const { page, go, shot, fits, context, errors } = session;
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -7.8013, longitude: 110.3646 });
  const step = (name, distance, type, modifier) => ({
    name,
    distance,
    maneuver: { type, modifier },
  });
  await context.route('https://routing.openstreetmap.de/**', (handler) =>
    handler.fulfill({
      json: {
        code: 'Ok',
        routes: [
          {
            distance: 1_110,
            duration: 300,
            geometry: {
              coordinates: [
                [110.3646, -7.8013],
                [110.3646, -7.7933],
                [110.3666, -7.7933],
              ],
            },
            legs: [
              {
                steps: [
                  step('Jalan Ahmad Yani', 890, 'depart', 'straight'),
                  step('Jalan Malioboro', 220, 'turn', 'right'),
                  step('', 0, 'arrive', 'straight'),
                ],
              },
            ],
          },
        ],
      },
    }),
  );
  await go(`/admin/outlets/${outlet.id}/rute`);
  await page.getByText('Belok kanan ke Jalan Malioboro').waitFor();
  await fits();
  await shot('rute');
  await page.getByRole('button', { name: 'Mulai panduan' }).click();
  await context.setGeolocation({ latitude: -7.7973, longitude: 110.3646 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('.app-main').scrollTo(0, 0));
  await shot('panduan');
  await context.setGeolocation({ latitude: -7.79331, longitude: 110.36655 });
  await page
    .getByText('Sudah sampai')
    .first()
    .waitFor({ timeout: 10_000 })
    .catch(() => errors.push('tidak menyatakan sudah sampai'));
  await finish(session, prefix);
}

/** Satu bagian yang gagal tidak menghentikan pemeriksaan bagian lain. */
const safe = (name, work) =>
  work.catch((error) =>
    problems.push(`[${name}] ${error.message.split('\n')[0]}`),
  );

try {
  await Promise.all([
    safe('oranye-ponsel', modals('oranye-ponsel', PONSEL, false)),
    safe('android', android()),
  ]);
  await Promise.all([
    safe('oranye-tablet', modals('oranye-tablet', TABLET, true)),
    safe('rute-ponsel', route('rute-ponsel', PONSEL)),
  ]);
  await Promise.all([
    safe('rute-tablet', route('rute-tablet', TABLET)),
    safe(
      'bilah-ponsel',
      systemBars('bilah-ponsel', PONSEL, {
        top: 32,
        bottom: 48,
        left: 0,
        right: 0,
      }),
    ),
  ]);
  await Promise.all([
    safe(
      'bilah-tablet',
      systemBars('bilah-tablet', TABLET, {
        top: 28,
        bottom: 48,
        left: 0,
        right: 0,
      }),
    ),
    // Ponsel dimiringkan: navbar tiga tombol pindah ke samping.
    safe(
      'bilah-miring',
      systemBars(
        'bilah-miring',
        { width: PONSEL.height, height: PONSEL.width },
        { top: 28, bottom: 0, left: 0, right: 48 },
      ),
    ),
  ]);
} finally {
  await browser.close();
}
report(problems);
