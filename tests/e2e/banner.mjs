/** Editor banner: menggambar dengan tetikus sungguhan, lalu memeriksa desain yang tersimpan. */
import assert from 'node:assert/strict';
import {
  allDocs,
  chosen,
  launch,
  open,
  PONSEL,
  report,
  TABLET,
} from './bantu.mjs';

const browser = await launch();
const { page, context, errors, shot, go } = await open(browser, 'admin', {
  viewport: TABLET,
  prefix: 'banner',
});
const button = (name) => page.getByRole('button', { name, exact: true });
const tab = (name) => page.getByRole('tab', { name }).click();
const layers = (kind) =>
  page.locator(`[data-layer]${kind ? `[data-kind="${kind}"]` : ''}`);
const near = (a, b, gap = 3) => Math.abs(a - b) <= gap;
const middle = (box) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});
const drag = async (from, to, steps = 8) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
};
const saved = async (name) => {
  for (let i = 0; i < 20; i++) {
    const found = (await allDocs('banners')).find(
      (banner) => banner.title === name,
    );
    if (found)
      return {
        ...found,
        design:
          typeof found.design === 'string'
            ? JSON.parse(found.design)
            : found.design,
      };
    await page.waitForTimeout(300);
  }
  throw new Error(`banner ${name} tidak tersimpan`);
};
const step = async (name, work) => {
  if (!chosen(name)) return;
  try {
    await work();
    console.log(`ok   ${name}`);
  } catch (e) {
    await shot(`gagal-${name.replaceAll(' ', '-')}`);
    errors.push(`${name}: ${e.message}`);
  }
};

await page.evaluate(() =>
  localStorage.setItem('moora_active_outlet_id', 'pusat'),
);
await go('/admin/self-order/banners');
await page.getByRole('button', { name: 'Buat banner' }).first().click();
await page.getByRole('tablist', { name: 'Alat banner' }).waitFor();

await step('tambah dan geser lapisan', async () => {
  await tab('Teks');
  await button('Tambah Harga').click();
  const price = layers('teks').last();
  await price.getByText('Rp25.000').waitFor();
  const before = await price.boundingBox();
  await drag(middle(before), {
    x: middle(before).x - 90,
    y: middle(before).y + 30,
  });
  const after = await price.boundingBox();
  assert.ok(
    near(after.x, before.x - 90, 14),
    `bergeser ${after.x - before.x}px`,
  );
  await button('Urungkan').click();
  assert.ok(
    near((await price.boundingBox()).x, before.x),
    'geseran bisa diurungkan',
  );
  await button('Ulangi').click();
  assert.ok(
    near((await price.boundingBox()).x, after.x),
    'geseran bisa diulangi',
  );
});

await step('ubah ukuran dan putar', async () => {
  await tab('Elemen');
  await page.getByRole('textbox', { name: 'Cari elemen' }).fill('instagram');
  await button('Instagram').click();
  const logo = layers('bentuk').last();
  const before = await logo.boundingBox();
  const corner = middle(
    await page.locator('[data-handle="1,1"]').boundingBox(),
  );
  await drag(corner, { x: corner.x + 40, y: corner.y + 40 });
  const bigger = await logo.boundingBox();
  assert.ok(bigger.width > before.width + 20, 'membesar saat sudutnya ditarik');
  assert.ok(
    near(bigger.width / bigger.height, before.width / before.height, 0.05),
    'perbandingannya tetap',
  );
  assert.ok(
    near(bigger.x, before.x) && near(bigger.y, before.y),
    'sudut seberangnya diam',
  );
  const turn = middle(await page.locator('[data-turn]').boundingBox());
  const center = middle(bigger);
  await drag(turn, { x: center.x - (turn.y - center.y), y: center.y });
  await shot('putar');
});

await step('tulis langsung di kanvas', async () => {
  await tab('Teks');
  await button('Judul besar').click();
  await layers('teks').last().dblclick();
  const field = page.getByRole('textbox', { name: 'Tulisan di kanvas' });
  await field.waitFor();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Kopi hemat pagi');
  await page.keyboard.press('Escape');
  await layers('teks').last().getByText('Kopi hemat pagi').waitFor();
});

await step('gandakan dan hapus lewat papan ketik', async () => {
  const count = await layers().count();
  await page.keyboard.press('Control+d');
  assert.equal(await layers().count(), count + 1);
  await page.keyboard.press('Delete');
  assert.equal(await layers().count(), count);
});

await step('penghapus latar', async () => {
  // Kotak merah di atas latar putih, 120 x 80.
  const photo = Buffer.from(
    await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), {
        width: 120,
        height: 80,
      });
      const pen = canvas.getContext('2d');
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, 120, 80);
      pen.fillStyle = '#c00';
      pen.fillRect(40, 20, 40, 40);
      return canvas.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );
  await tab('Foto');
  await page
    .locator('input[type=file][accept*="image"]')
    .first()
    .setInputFiles({ name: 'kotak.png', mimeType: 'image/png', buffer: photo });
  await layers('gambar').first().waitFor();
  await page.getByRole('button', { name: 'Hapus latar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hapus latar' });
  await dialog.getByRole('button', { name: 'Hapus latar' }).click();
  await dialog
    .getByRole('button', { name: 'Urungkan' })
    .and(page.locator(':enabled'))
    .waitFor();
  await shot('hapus-latar');
  await dialog.getByRole('button', { name: 'Simpan' }).click();
  await dialog.waitFor({ state: 'detached' });
  const image = await layers('gambar')
    .first()
    .locator('img')
    .evaluate(async (element) => {
      await element.decode();
      const canvas = Object.assign(document.createElement('canvas'), {
        width: element.naturalWidth,
        height: element.naturalHeight,
      });
      canvas.getContext('2d').drawImage(element, 0, 0);
      return {
        width: canvas.width,
        height: canvas.height,
        center: [
          ...canvas
            .getContext('2d')
            .getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data,
        ],
      };
    });
  // Sisi kosong dipangkas, jadi yang tersisa hanya kotaknya.
  assert.ok(
    near(image.width, image.height, 2),
    `${image.width} x ${image.height}`,
  );
  assert.deepEqual(image.center, [204, 0, 0, 255]);
  // Foto baru diunggah ke layanan luar saat disimpan, jadi dilepas lagi di uji ini.
  await page.keyboard.press('Delete');
  assert.equal(await layers('gambar').count(), 0);
});

await step('unduh dan pratinjau', async () => {
  const file = page.waitForEvent('download', { timeout: 40_000 });
  const began = Date.now();
  await button('Unduh gambar').click();
  assert.match((await file).suggestedFilename(), /\.png$/);
  console.log(`     gambar jadi dalam ${Date.now() - began} ms`);
  await button('Pratinjau').click();
  await page.getByRole('dialog').waitFor();
  await shot('pratinjau');
  await page.keyboard.press('Escape');
});

await step('simpan', async () => {
  await tab('Latar');
  await shot('latar');
  await tab('Atur');
  await page.getByLabel('Nama banner').fill('Uji banner');
  await shot('editor');
  await button('Simpan').click();
  const { design, is_active } = await saved('Uji banner');
  assert.equal(is_active, true);
  assert.ok(
    design.layers.some(
      (layer) =>
        layer.kind === 'bentuk' &&
        layer.shape === 'instagram' &&
        Math.abs(layer.rotate) > 45,
    ),
    'logo terputar tersimpan',
  );
  assert.ok(
    design.layers.some(
      (layer) =>
        layer.kind === 'teks' && layer.html.includes('Kopi hemat pagi'),
    ),
    'tulisan tersimpan',
  );
  await page.getByText('Uji banner').first().waitFor();
  await shot('daftar');
});

await step('editor di ponsel', async () => {
  await page.setViewportSize(PONSEL);
  await page.getByRole('button', { name: 'Ubah Uji banner' }).click();
  await page.getByRole('tablist', { name: 'Alat banner' }).waitFor();
  await shot('ponsel');
  await layers('teks').first().click();
  await shot('ponsel-lapisan');
  const over = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  assert.ok(over <= 1, `melebar ${over}px`);
});

await context.close();
await browser.close();
report(errors);
