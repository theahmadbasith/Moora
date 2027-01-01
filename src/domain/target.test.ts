import { describe, expect, it } from 'vitest';
import {
  dayTotals,
  heat,
  monthDates,
  monthGrid,
  monthPace,
  project,
  type DayTotal,
} from './target';

const day = (date: string, total: number): DayTotal => ({
  date,
  total,
  count: total ? 1 : 0,
});
/** Februari 2027 tepat empat minggu dan dimulai hari Senin. */
const month = (value: (index: number) => number): DayTotal[] =>
  monthDates('2027-02-10').map((date, index) => day(date, value(index)));

describe('tanggal bulan', () => {
  it('panjang bulan dan tahun kabisat benar', () => {
    expect(monthDates('2027-02-10')).toHaveLength(28);
    expect(monthDates('2028-02-01').at(-1)).toBe('2028-02-29');
    expect(monthDates('2026-12-31')[0]).toBe('2026-12-01');
  });
  it('outlet dijumlahkan per tanggal dan hari kosong tetap ada', () =>
    expect(
      dayTotals(
        [day('2027-02-01', 5), day('2027-02-01', 7), day('2027-01-31', 99)],
        ['2027-02-01', '2027-02-02'],
      ).map((row) => [row.total, row.count]),
    ).toEqual([
      [12, 2],
      [0, 0],
    ]));
  it('kalender dimulai dari Senin', () => {
    expect(monthGrid(month(() => 1))[0]?.date).toBe('2027-02-01');
    // 1 Januari 2027 hari Jumat.
    const january = monthGrid(
      monthDates('2027-01-05').map((date) => day(date, 0)),
    );
    expect(january.slice(0, 5).map((cell) => cell?.date)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      '2027-01-01',
    ]);
    expect(monthGrid([])).toEqual([]);
  });
});

describe('perkiraan akhir bulan', () => {
  it('akhir pekan yang ramai ditebak dari akhir pekan sebelumnya', () => {
    const today = '2027-02-15';
    const weekend = (index: number) => (index % 7 >= 5 ? 200 : 100);
    const days = month((index) => (index < 14 ? weekend(index) : 0));
    // Empat minggu masing-masing 900.
    expect(project(days, today)).toBe(3600);
  });
  it('hari ini yang sudah ramai tidak ditebak lebih kecil', () => {
    const days = month((index) => (index < 14 ? 100 : index === 14 ? 500 : 0));
    expect(project(days, '2027-02-15')).toBe(1400 + 500 + 1300);
  });
  it('outlet yang baru buka tidak dirata-rata dengan hari sebelum buka', () => {
    const days = month((index) => (index >= 10 && index < 14 ? 100 : 0));
    expect(project(days, '2027-02-15')).toBe(400 + 1400);
  });
  it('data terlalu sedikit tidak ditebak', () =>
    expect(
      project(
        month((index) => (index < 2 ? 100 : 0)),
        '2027-02-03',
      ),
    ).toBe(null));
});

describe('kemajuan target', () => {
  const days = month((index) => (index < 14 ? 100 : 0));
  const today = '2027-02-15';
  it('menghitung sisa yang perlu dikejar per hari', () =>
    expect(monthPace(2_800, days, today)).toMatchObject({
      achieved: 1_400,
      share: 0.5,
      due: 0.5,
      daysLeft: 14,
      perDay: 100,
      projection: 2_800,
      pace: 'sesuai',
    }));
  it('membedakan tertinggal, tercapai, dan awal bulan', () => {
    expect(monthPace(4_000, days, today).pace).toBe('tertinggal');
    expect(monthPace(1_000, days, today)).toMatchObject({
      pace: 'tercapai',
      perDay: 0,
    });
    expect(
      monthPace(
        1_000,
        month(() => 0),
        '2027-02-01',
      ).pace,
    ).toBe('awal');
  });
  it('warna kalender hanya kosong untuk hari tanpa penjualan', () => {
    expect([0, 1, 50, 100].map((total) => heat(total, 100))).toEqual([
      0, 1, 2, 4,
    ]);
    expect(heat(5, 0)).toBe(0);
  });
});
