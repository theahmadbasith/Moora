import { describe, expect, it } from 'vitest';
import {
  MAX_LAYERS,
  NEW_BANNER,
  RATIOS,
  heightOf,
  type BannerDesign,
} from '@/banner/model';
import { bannerRow, readBanner } from '@/banner/read';
import { shapeOf, SHAPES } from '@/banner/shapes';
import { cleanHtml, plainText, safeLink } from '@/banner/text';
import { ICONS } from '@/banner/icons';
import { angleTo, areaOf, resizeBox, scaleLayer, snapMove } from './geometry';
import { change, redo, undo } from './history';
import {
  addLayers,
  align,
  copyLayers,
  distribute,
  make,
  moveLayer,
  removeLayers,
  reorder,
  setGroup,
  setRatio,
  withGroup,
} from './ops';
import { TEMPLATES } from './templates';

const box = (id: string, x: number, y: number, w = 10, h = 10) =>
  make('bentuk', { id, x, y, w, h });
const design = (...layers: BannerDesign['layers']): BannerDesign => ({
  ...NEW_BANNER,
  ratio: '1:1',
  layers,
});
const order = (value: BannerDesign) =>
  value.layers.map((layer) => layer.id).join('');

describe('isi banner', () => {
  it('membuang semua yang bisa menjalankan kode', () => {
    for (const bad of [
      '<img/onerror=alert(1) src=x>',
      '<svg/onload=alert(1)>',
      '<scr<script>x</script>ipt>alert(1)</script>',
      '<b onclick="x()">',
      '<<img src=x onerror=alert(1)>>',
      '<iframe src="javascript:x">',
      '<img src=x onerror=alert(1) ',
    ]) {
      const holder = document.createElement('div');
      holder.innerHTML = cleanHtml(bad);
      const all = [...holder.querySelectorAll('*')];
      expect(
        all.every(
          (el) =>
            ['B', 'I', 'BR', 'SPAN'].includes(el.tagName) &&
            !el.attributes.length,
        ),
        bad,
      ).toBe(true);
    }
  });
  it('mempertahankan format teks dan warna', () => {
    expect(
      cleanHtml(
        '<B class="x">Diskon</B> <span style="font-size:90px; color: #ff0000">50%</span>',
      ),
    ).toBe('<b>Diskon</b> <span style="color:#ff0000">50%</span>');
    expect(plainText('<div>Diskon</div><b>50%</b>&nbsp;')).toBe('Diskon 50%');
  });
  it('hanya menerima alamat web', () => {
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('wa.me/628123')).toBe('https://wa.me/628123');
  });
  it('nilai berbahaya dari database tidak sampai ke gaya halaman', () => {
    const read = readBanner({
      design: JSON.stringify({
        name: 'x',
        ratio: '9:99',
        background: {
          type: 'foto',
          url: 'https://x.id/a.png") url(x',
          paint: { type: 'solid', color: 'red;background:url(//jahat)' },
        },
        layers: [
          { kind: 'gambar', url: 'javascript:alert(1)' },
          { kind: 'asing' },
          {
            kind: 'bentuk',
            fill: {
              type: 'linear',
              angle: 'x',
              stops: [{ color: 'url(x)' }, { color: '#fff', at: 999 }],
            },
            w: 1e9,
          },
          {
            kind: 'tombol',
            text: 'Buka',
            target: { to: 'web', url: 'javascript:alert(1)' },
          },
        ],
      }),
    });
    expect(read).toMatchObject({
      ratio: '21:9',
      background: { type: 'warna', url: '', paint: { color: '#ffffff' } },
    });
    expect(read.layers).toHaveLength(2);
    expect(read.layers[0]).toMatchObject({
      w: 300,
      fill: { angle: 135, stops: [{ color: '#ffffff' }, { at: 100 }] },
    });
    expect(read.layers[1]).toMatchObject({ target: { to: 'web', url: '' } });
  });
  it('isian rusak tidak membuat halaman berhenti', () => {
    expect(readBanner({ title: 'Promo', design: '{rusak' })).toMatchObject({
      name: 'Promo',
      layers: [],
    });
  });
  it('disimpan lalu dibaca kembali tanpa berubah', () => {
    for (const template of TEMPLATES) {
      const made = { ...template.build(), name: template.label };
      expect(readBanner(bannerRow(made)), template.id).toEqual(made);
    }
  });
  it('banner versi lama menjadi lapisan dengan letak yang sama', () => {
    const read = readBanner({
      version: 2,
      title: '<b>Kopi hemat</b>',
      heading: 'Promo',
      button_text: 'x',
      buttonText: 'Lihat',
      link: 'wa.me/62',
      bgType: 'gradient',
      bgGradient: 'linear-gradient(90deg, #15803d, #38bdf8)',
      titlePos: { x: 10, y: 40, w: 60 },
      overlays: [
        { id: 'a', imageUrl: 'https://x.id/a.png', x: 70, y: 40, scale: 2 },
      ],
    });
    expect(read.name).toBe('Kopi hemat');
    expect(read.background.paint).toMatchObject({
      angle: 90,
      stops: [{ color: '#15803d' }, { color: '#38bdf8' }],
    });
    expect(read.layers.map((layer) => layer.kind)).toEqual([
      'gambar',
      'teks',
      'teks',
      'tombol',
    ]);
    expect(read.layers[0]).toMatchObject({ x: 70, w: 40 });
    expect(read.layers[2]).toMatchObject({ x: 40, y: 40, w: 60 });
    expect(read.layers[3]).toMatchObject({
      target: { to: 'web', url: 'https://wa.me/62' },
    });
  });
});

describe('templat dan elemen', () => {
  it('semua bentuk dan ikon di templat memang ada, dan isinya di dalam batas', () => {
    for (const template of TEMPLATES)
      for (const layer of template.build().layers) {
        if (layer.kind === 'bentuk')
          expect(shapeOf(layer.shape).id, template.id).toBe(layer.shape);
        if (layer.kind === 'ikon')
          expect(
            ICONS.some((item) => item.id === layer.icon),
            `${template.id} ${layer.icon}`,
          ).toBe(true);
      }
    expect(new Set(SHAPES.map((shape) => shape.id)).size).toBe(SHAPES.length);
    expect(new Set(ICONS.map((item) => item.id)).size).toBe(ICONS.length);
  });
});

describe('mengatur lapisan', () => {
  it('urutan melewati satu lapisan lain', () => {
    const start = design(
      box('a', 10, 10),
      box('b', 20, 10),
      box('c', 30, 10),
      box('d', 40, 10),
    );
    expect(order(reorder(start, ['a'], 'naik'))).toBe('bacd');
    expect(order(reorder(start, ['a', 'c'], 'naik'))).toBe('bdac');
    expect(order(reorder(start, ['d'], 'belakang'))).toBe('dabc');
    expect(reorder(start, ['d'], 'naik')).toBe(start);
    expect(order(moveLayer(start, 3, 0))).toBe('dabc');
  });
  it('rata ke kanvas untuk satu lapisan, saling rata untuk beberapa', () => {
    const start = design(box('a', 30, 30), box('b', 60, 70, 20));
    expect(align(start, ['a'], 'kiri', {}).layers[0].x).toBe(5);
    expect(
      align(start, ['a', 'b'], 'kanan', {}).layers.map((layer) => layer.x),
    ).toEqual([65, 60]);
    const grouped = setGroup(start, ['a', 'b'], true);
    // Kelompok bergerak sebagai satu benda: lebar 25 sampai 70.
    expect(
      align(grouped, ['a', 'b'], 'tengah', {}).layers.map((layer) => layer.x),
    ).toEqual([32.5, 62.5]);
  });
  it('membagi jarak sama rata', () => {
    expect(
      distribute(
        design(box('a', 5, 50), box('b', 20, 50), box('c', 95, 50)),
        ['a', 'b', 'c'],
        'x',
        {},
      ).layers.map((layer) => layer.x),
    ).toEqual([5, 50, 95]);
  });
  it('kelompok dipilih bersama dan salinannya punya kelompok sendiri', () => {
    const grouped = setGroup(
      design(box('a', 5, 5), box('b', 20, 5), box('c', 30, 5)),
      ['a', 'b'],
      true,
    );
    expect(withGroup(grouped, ['a'])).toEqual(['a', 'b']);
    const copies = copyLayers(grouped.layers.slice(0, 2));
    expect(copies[0].group).toBe(copies[1].group);
    expect(copies[0].group).not.toBe(grouped.layers[0].group);
  });
  it('lapisan terkunci tidak terhapus dan jumlahnya dibatasi', () => {
    expect(
      removeLayers(
        design({ ...box('a', 5, 5), locked: true }, box('b', 5, 5)),
        ['a', 'b'],
      ).layers,
    ).toHaveLength(1);
    expect(
      addLayers(
        NEW_BANNER,
        Array.from({ length: 60 }, (_, index) => box(String(index), 1, 1)),
      ).layers,
    ).toHaveLength(MAX_LAYERS);
  });
  it('mengganti ukuran kanvas tidak mendorong isi keluar', () => {
    for (const template of TEMPLATES)
      for (const { value } of RATIOS) {
        const before = template.build();
        const after = setRatio(before, value);
        expect(after.ratio).toBe(value);
        after.layers.forEach((layer, index) => {
          const old = before.layers[index];
          if (old.x - old.w / 2 >= 0 && old.x + old.w / 2 <= 100)
            expect(
              layer.x + layer.w / 2,
              `${template.id} ${value}`,
            ).toBeLessThanOrEqual(100.02);
        });
      }
  });
});

describe('hitungan kanvas', () => {
  it('menempel ke tengah kanvas dan tepi lapisan lain', () => {
    const area = areaOf({ cx: 30, cy: 20, w: 10, h: 10, rotate: 0 });
    expect(snapMove(area, 19.5, 0, [], 100, 1)).toMatchObject({
      dx: 20,
      guides: [{ axis: 'x', at: 50 }],
    });
    expect(
      snapMove(
        area,
        3,
        0,
        [{ left: 38.4, right: 60, top: 0, bottom: 5 }],
        100,
        1,
      ).dx,
    ).toBeCloseTo(3.4);
    expect(snapMove(area, 7, 7, [], 100, 0.5)).toEqual({
      dx: 7,
      dy: 7,
      guides: [],
    });
  });
  it('sisi yang berlawanan diam saat ditarik, juga ketika diputar', () => {
    const start = { cx: 50, cy: 50, w: 20, h: 10, rotate: 0 };
    expect(resizeBox(start, { x: 1, y: 0 }, 10, 5)).toMatchObject({
      w: 30,
      h: 10,
      cx: 55,
      cy: 50,
    });
    const turned = resizeBox({ ...start, rotate: 90 }, { x: 1, y: 0 }, 0, 10);
    expect(turned.w).toBeCloseTo(30);
    expect(turned.cy).toBeCloseTo(55);
    const corner = resizeBox(start, { x: 1, y: 1 }, 20, 10);
    expect(corner.scale).toBeCloseTo(2);
    expect(corner.cx - corner.w / 2).toBeCloseTo(40);
  });
  it('putaran menempel di kelipatan 15', () => {
    const start = { cx: 50, cy: 50, w: 20, h: 10, rotate: 0 };
    expect(angleTo(start, 50, 80)).toBe(0);
    expect(angleTo(start, 20, 51)).toBe(90);
  });
  it('membesarkan teks ikut membesarkan hurufnya', () => {
    expect(scaleLayer(make('teks', { w: 20, size: 4 }), 1.5)).toMatchObject({
      w: 30,
      size: 6,
    });
  });
});

it('satu geseran menjadi satu langkah urungkan', () => {
  let time = change(
    { past: [] as number[], now: 0, next: [] as number[] },
    1,
    'geser',
  );
  time = change(change(time, 2, 'geser'), 3, 'lain');
  expect(undo(time).now).toBe(2);
  expect(undo(undo(time)).now).toBe(0);
  expect(redo(undo(time)).now).toBe(3);
  expect(change(undo(time), 9).next).toEqual([]);
  expect(heightOf('4:5')).toBe(1.25);
});
