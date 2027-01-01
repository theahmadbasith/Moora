import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  isIsoDate,
  longDate,
  monthGrid,
  orderRange,
  shortDate,
} from './calendar';

describe('kalender', () => {
  it('memuat enam minggu mulai Senin', () => {
    const grid = monthGrid(2027, 0);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toEqual({ iso: '2026-12-28', day: 28, outside: true });
    expect(grid[4]).toEqual({ iso: '2027-01-01', day: 1, outside: false });
  });
  it('menggeser hari dan bulan melewati tahun dan bulan pendek', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });
  it('menolak tanggal yang tidak ada', () => {
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
  });
  it('menulis tanggal dalam bahasa Indonesia dan menukar rentang terbalik', () => {
    expect(longDate('2027-01-01')).toBe('Jumat, 1 Januari 2027');
    expect(shortDate('2027-08-09')).toBe('9 Agu 2027');
    expect(orderRange('2027-02-01', '2027-01-01')).toEqual({
      from: '2027-01-01',
      to: '2027-02-01',
    });
  });
});
