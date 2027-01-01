import { describe, expect, it } from 'vitest';
import { distanceKm, distanceText, parsePoint, pointOf } from './geo';

describe('lokasi outlet', () => {
  it('membaca koordinat dan tautan Google Maps', () => {
    expect(parsePoint('-7.4706, 110.2178')).toEqual({
      latitude: -7.4706,
      longitude: 110.2178,
    });
    expect(parsePoint('https://www.google.com/maps/@-7.5,110.2,17z')).toEqual({
      latitude: -7.5,
      longitude: 110.2,
    });
    // Titik tempat, bukan titik tengah layar.
    expect(
      parsePoint(
        'https://www.google.com/maps/place/X/@-7.5,110.2,17z/data=!3d-7.4706!4d110.2178',
      ),
    ).toEqual({ latitude: -7.4706, longitude: 110.2178 });
    expect(parsePoint('https://maps.google.com/?q=-7.47%2C110.21')).toEqual({
      latitude: -7.47,
      longitude: 110.21,
    });
  });
  it('menolak teks lain dan angka di luar bumi', () => {
    for (const bad of [
      'Alun-alun Magelang',
      '-97, 110',
      '',
      '0,0',
      'https://maps.app.goo.gl/abc',
    ])
      expect(parsePoint(bad)).toBeNull();
    expect(pointOf({ latitude: null, longitude: 1 })).toBeNull();
  });
  it('menghitung jarak', () => {
    const km = distanceKm(
      { latitude: -7.4706, longitude: 110.2178 },
      { latitude: -7.4797, longitude: 110.2177 },
    );
    expect(km).toBeGreaterThan(0.99);
    expect(km).toBeLessThan(1.03);
    expect(distanceText(0.234)).toBe('230 m');
    expect(distanceText(2.34)).toBe('2,3 km');
  });
});
