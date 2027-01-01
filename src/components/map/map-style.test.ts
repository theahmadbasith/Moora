import { describe, expect, it } from 'vitest';
import { contrast } from '@/domain/color';
import { darkPaint, styleUrl } from './map-style';

const color = (layer: string, property: string): string =>
  Object.fromEntries(darkPaint(layer))[property];

describe('peta gelap', () => {
  const ground = color('background', 'background-color');
  it('tiap tema memakai gayanya sendiri', () =>
    expect(styleUrl(true)).not.toBe(styleUrl(false)));
  it.each(['place_city', 'place_village', 'highway_name_other', 'water_name'])(
    'tulisan %s terbaca di atas dasarnya',
    (layer) =>
      expect(contrast(color(layer, 'text-color'), ground)).toBeGreaterThan(4.5),
  );
  it('jalan besar lebih menonjol daripada jalan kecil', () => {
    const minor = contrast(color('highway_minor', 'line-color'), ground);
    const major = contrast(color('highway_major_inner', 'line-color'), ground);
    expect(minor).toBeGreaterThan(1.5);
    expect(major).toBeGreaterThan(minor);
  });
  it('lapisan yang tidak dikenal dibiarkan', () =>
    expect(darkPaint('poi_cafe')).toEqual([]));
});
