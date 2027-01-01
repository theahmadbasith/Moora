import { expect, it } from 'vitest';
import { cleanHex, contrast, hexToHsv, hsvToHex, readableOn } from './color';

it('kode warna dirapikan, dan yang bukan warna ditolak', () => {
  expect(cleanHex('ABC')).toBe('#aabbcc');
  expect(cleanHex(' #0983FC ')).toBe('#0983fc');
  expect(cleanHex('biru')).toBeNull();
});
it('warna kembali sama setelah diubah ke HSV', () => {
  for (const hex of [
    '#0983fc',
    '#000000',
    '#ffffff',
    '#f47230',
    '#00b894',
    '#7f7f7f',
  ])
    expect(hsvToHex(hexToHsv(hex))).toBe(hex);
});
it('tulisan memilih warna yang paling terbaca', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  expect(readableOn('#fde047')).toBe('#0f172a');
  expect(readableOn('#1e3a8a')).toBe('#ffffff');
});
