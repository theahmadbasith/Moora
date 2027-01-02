import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from './theme';
import {
  DEFAULT_WIDGET,
  MAX_SHORTCUTS,
  moveShortcut,
  readWidget,
  salesToday,
  toggleShortcut,
  widgetColors,
  type WidgetLook,
} from './widget';

describe('pengaturan widget', () => {
  it('memakai bawaan saat belum pernah diatur', () => {
    expect(readWidget(null)).toEqual(DEFAULT_WIDGET);
  });
  it('membuang halaman asing dan yang kembar', () => {
    const { paths } = readWidget({
      paths: ['/admin/cashier', 'https://contoh.com', 7, '/admin/cashier'],
    });
    expect(paths).toEqual(['/admin/cashier']);
  });
  it('menghormati pilihan kosong', () => {
    expect(readWidget({ paths: [] }).paths).toEqual([]);
  });
  it('tidak menampilkan penjualan tanpa diminta', () => {
    expect(readWidget({ showSales: 'ya' }).showSales).toBe(false);
  });
  it('menolak pilihan kesembilan', () => {
    const full = Array.from({ length: MAX_SHORTCUTS }, (_, i) => `/admin/${i}`);
    expect(toggleShortcut(full, '/admin/lain')).toBe(full);
    expect(toggleShortcut(full, '/admin/0')).toHaveLength(MAX_SHORTCUTS - 1);
  });
  it('menggeser urutan tanpa keluar batas', () => {
    const paths = ['a', 'b', 'c'];
    expect(moveShortcut(paths, 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveShortcut(paths, 'a', -1)).toBe(paths);
    expect(moveShortcut(paths, 'c', 1)).toBe(paths);
    expect(moveShortcut(paths, 'z', 1)).toBe(paths);
  });
});

const channel = (value: number) => {
  const part = value / 255;
  return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) =>
    channel(parseInt(hex.slice(at, at + 2), 16)),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe.each(['terang', 'gelap', 'tema'] as WidgetLook[])(
  'warna widget %s',
  (look) => {
    it.each(THEME_COLORS.map((theme) => [theme.name, theme.hue]))(
      'terbaca di tema %s',
      (_, hue) => {
        const colors = widgetColors(hue, look);
        expect(contrast(colors.text, colors.background)).toBeGreaterThan(4.5);
        expect(contrast(colors.soft, colors.background)).toBeGreaterThan(4.5);
        expect(contrast(colors.icon, colors.chip)).toBeGreaterThan(3);
      },
    );
  },
);

describe('penjualan hari ini', () => {
  const now = new Date('2027-01-02T03:00:00Z');
  const order = (createdAt: string, status = 'lunas', total = 10_000) => ({
    createdAt,
    status,
    total,
  });
  it('hanya menghitung yang lunas', () => {
    expect(
      salesToday(
        [
          order('2027-01-02T01:00:00Z'),
          order('2027-01-02T01:00:00Z', 'batal'),
          order('2027-01-02T01:00:00Z', 'belum lunas'),
        ],
        now,
      ),
    ).toEqual({ total: 10_000, count: 1 });
  });
  it('berganti hari pada tengah malam Jakarta', () => {
    expect(
      salesToday(
        [order('2027-01-01T16:59:00Z'), order('2027-01-01T17:01:00Z')],
        now,
      ).count,
    ).toBe(1);
  });
});
