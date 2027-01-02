import { describe, expect, it } from 'vitest';
import { pinProblem, randomPin, waitAfter, weakPin } from './pin';

describe('PIN kasir', () => {
  it('menolak PIN yang mudah ditebak', () => {
    for (const pin of ['123456', '654321', '000000', '121212', '123123'])
      expect(weakPin(pin)).toBe(true);
    expect(weakPin('493817')).toBe(false);
  });
  it('hanya menerima enam angka', () => {
    expect(pinProblem('12345')).toContain('6 angka');
    expect(pinProblem('49381a')).toContain('6 angka');
    expect(pinProblem('493817')).toBeNull();
  });
  it('PIN acak selalu sah', () => {
    for (let i = 0; i < 500; i++) expect(pinProblem(randomPin())).toBeNull();
  });
  it('jeda memanjang setelah salah lima kali', () => {
    expect(waitAfter(4)).toBe(0);
    expect(waitAfter(5)).toBe(60_000);
    expect(waitAfter(7)).toBe(240_000);
    expect(waitAfter(50)).toBe(900_000);
  });
});
