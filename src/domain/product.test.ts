import { expect, it } from 'vitest';
import { sortCategories } from './categories';
import { cleanVariants, nextSku } from './product';

it('kode produk melanjutkan nomor terakhir', () => {
  expect(
    nextSku('Kopi Susu Gula Aren', ['KSG0007', 'KSGX', undefined, 'KOP0099']),
  ).toBe('KSG0008');
  expect(nextSku('  (Es) teh ', [])).toBe('ET0001');
  expect(nextSku('***', [])).toBe('PRD0001');
});
it('varian kosong dibuang dan yang setengah terisi ditolak', () => {
  const g = (name: string, ...options: [string, number][]) => ({
    name,
    type: 'single' as const,
    required: false,
    options: options.map(([n, price]) => ({ name: n, price })),
  });
  expect(
    cleanVariants([g(' Ukuran ', ['Besar', 5000], ['', 0]), g('')]),
  ).toEqual({ groups: [g('Ukuran', ['Besar', 5000])], problem: null });
  expect(cleanVariants([g('', ['Besar', 0])]).problem).toContain(
    'nama kelompok',
  );
  expect(cleanVariants([g('Gula')]).problem).toContain('Gula');
  expect(cleanVariants([g('Gula', ['', 500])]).problem).toContain(
    'belum diberi nama',
  );
  expect(
    cleanVariants([g('Gula', ['Less', 0], ['less', 0])]).problem,
  ).toContain('sama');
});
it('kategori diurutkan tanpa yang sudah dihapus', () => {
  const c = { color: '', icon: '' };
  expect(
    sortCategories([
      { ...c, name: 'B' },
      { ...c, name: 'A' },
      { ...c, name: 'Z', order: 0 },
      { ...c, name: 'X', isDeleted: 1 },
    ]).map((x) => x.name),
  ).toEqual(['Z', 'A', 'B']);
});
