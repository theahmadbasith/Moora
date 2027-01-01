import { describe, expect, it } from 'vitest';
import { NEW_BANNER, bannerRow, change, cleanHtml, plainText, readBanner, redo, safeLink, undo } from './banner';

describe('isi banner', () => {
  it('membuang semua yang bisa menjalankan kode', () => {
    for (const bad of ['<img/onerror=alert(1) src=x>', '<svg/onload=alert(1)>', '<scr<script>x</script>ipt>alert(1)</script>', '<b onclick="x()">', '<<img src=x onerror=alert(1)>>', '<iframe src="javascript:x">', '<img src=x onerror=alert(1) ']) {
      const holder = document.createElement('div');
      holder.innerHTML = cleanHtml(bad);
      const all = [...holder.querySelectorAll('*')];
      expect(all.every(el => ['B', 'I', 'BR', 'SPAN'].includes(el.tagName) && !el.attributes.length), bad).toBe(true);
    }
  });
  it('mempertahankan format teks dan warna', () => {
    expect(cleanHtml('<B class="x">Diskon</B> <span style="font-size:90px; color: #ff0000">50%</span>')).toBe('<b>Diskon</b> <span style="color:#ff0000">50%</span>');
    expect(plainText('<div>Diskon</div><b>50%</b>&nbsp;')).toBe('Diskon 50%');
  });
  it('hanya menerima alamat web', () => {
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('data:text/html,x')).toBeNull();
    expect(safeLink('wa.me/628123')).toBe('https://wa.me/628123');
    expect(safeLink('https://contoh.id/a')).toBe('https://contoh.id/a');
    expect(safeLink(' ')).toBeNull();
  });
  it('disimpan lalu dibaca kembali tanpa berubah', () => {
    const design = { ...NEW_BANNER, left: '#111111', angle: 90, link: 'https://contoh.id/', stickers: [{ id: 'a', imageUrl: 'https://x.id/a.png', x: 70, y: 40, scale: 1.5, rotate: 10, flipX: true, borderRadius: 5, filter: NEW_BANNER.bgFilter }] };
    expect(readBanner(bannerRow(design))).toEqual(design);
  });
  it('banner lama dengan satu stiker tetap terbaca', () => {
    const d = readBanner({ title: 'Lama', imageUrl: 'preset:green', overlayImageUrl: 'https://x.id/a.png', overlayPos: { x: 10, y: 20 }, overlayScale: 2 });
    expect(d.stickers[0]).toMatchObject({ x: 10, y: 20, scale: 2, flipX: false });
    expect(d).toMatchObject({ bgType: 'gradient', imageUrl: '', shade: { enabled: true } });
    expect(readBanner(bannerRow({ ...d, shade: { ...d.shade, enabled: false } })).shade.enabled).toBe(false);
  });
});

it('satu geseran menjadi satu langkah urungkan', () => {
  let t = change({ past: [] as number[], now: 0, next: [] as number[] }, 1, 'geser');
  t = change(change(t, 2, 'geser'), 3, 'lain');
  expect(undo(t).now).toBe(2);
  expect(undo(undo(t)).now).toBe(0);
  expect(redo(undo(t)).now).toBe(3);
  expect(change(undo(t), 9).next).toEqual([]);
});
