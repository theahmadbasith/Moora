import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import {
  hslToHex,
  primaryHex,
  seriesOf,
  THEME_COLORS,
  themeOf,
  themeVariables,
  type Hsl,
} from './theme';

// ── Alat ukur: jarak warna di ruang OKLab, termasuk tiruan dua jenis buta warna (Machado 2009) ──
type Triple = [number, number, number];
type Matrix = [Triple, Triple, Triple];
const PROTAN: Matrix = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];
const DEUTAN: Matrix = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
const linear = (hex: string): Triple =>
  [1, 3, 5].map((start) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Triple;
const seen = (rgb: Triple, by?: Matrix): Triple =>
  by
    ? (by.map((row) =>
        Math.min(
          1,
          Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]),
        ),
      ) as Triple)
    : rgb;
const oklab = ([r, g, b]: Triple): Triple => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const distance = (a: string, b: string, by?: Matrix): number => {
  const x = oklab(seen(linear(a), by));
  const y = oklab(seen(linear(b), by));
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
const hexOf = (variable: string): string =>
  hslToHex(variable.replace(/%/g, '').split(' ').map(Number) as Hsl);

describe('tema', () => {
  it('mengubah HSL menjadi heksadesimal', () => {
    expect(hslToHex([0, 100, 50])).toBe('#ff0000');
    expect(hslToHex([120, 100, 25])).toBe('#008000');
    expect(hslToHex([220, 68, 43])).toBe('#2355b8');
  });

  it('memakai biru bila pilihan kosong atau tidak dikenal', () => {
    expect(themeOf(undefined).name).toBe('Biru');
    expect(themeOf('999').name).toBe('Biru');
  });

  it('memakai warna tema sebagai warna grafik pertama', () => {
    expect(seriesOf('142')[0]).toBe(primaryHex('142'));
    expect(seriesOf('142', true)[0]).toBe(primaryHex('142', true));
  });
});

describe.each(THEME_COLORS.map((theme) => [theme.name, theme.hue] as const))(
  'tema %s',
  (_name, hue) => {
    it.each([
      ['terang', false],
      ['gelap', true],
    ] as const)(
      'membedakan seri grafik yang bersebelahan di mode %s',
      (_, dark) => {
        const colors = seriesOf(hue, dark);
        expect(new Set(colors).size).toBe(5);
        for (let i = 1; i < colors.length; i++) {
          const pair = [colors[i - 1], colors[i]] as const;
          expect(distance(...pair), `biasa ${pair}`).toBeGreaterThan(15);
          expect(distance(...pair, PROTAN), `protan ${pair}`).toBeGreaterThan(
            8,
          );
          expect(distance(...pair, DEUTAN), `deutan ${pair}`).toBeGreaterThan(
            8,
          );
        }
        // Di diagram lingkaran, irisan mana pun bisa bertemu warna tema.
        for (const color of colors.slice(1))
          expect(
            distance(colors[0], color),
            `dengan warna tema ${color}`,
          ).toBeGreaterThan(12);
      },
    );

    it.each([
      ['terang', false],
      ['gelap', true],
    ] as const)('menjaga tulisan putih terbaca di mode %s', (_, dark) => {
      const css = themeVariables(hue, dark);
      for (const name of ['--brand-from', '--brand-to'])
        expect(
          contrast('#ffffff', hexOf(css[name])),
          name,
        ).toBeGreaterThanOrEqual(4.2);
      const primary = hexOf(css['--primary']);
      expect(contrast('#ffffff', primary)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(hexOf(css['--primary-text']), dark ? '#1b273a' : '#ffffff'),
      ).toBeGreaterThanOrEqual(4.5);
      for (const name of ['--brand-base', '--brand-deep'])
        expect(
          contrast('#ffffff', hexOf(css[name])),
          name,
        ).toBeGreaterThanOrEqual(7);
    });
  },
);
