import { describe, expect, it } from 'vitest';
import { busyHours, change, highlights, parts, previousRange } from './insight';

describe('perbandingan periode', () => {
  it('periode sebelumnya sama panjang dan tidak bertumpuk', () => {
    expect(previousRange({ from: '2026-03-01', to: '2026-03-07' })).toEqual({
      from: '2026-02-22',
      to: '2026-02-28',
    });
    expect(previousRange({ from: '2026-01-01', to: '2026-01-01' })).toEqual({
      from: '2025-12-31',
      to: '2025-12-31',
    });
  });
  it('tidak memberi persen bila sebelumnya nol', () => {
    expect(change(50, 0)).toBeNull();
    expect(change(150, 100)).toBe(50);
    expect(change(-50, -100)).toBe(50);
  });
});

describe('jam ramai', () => {
  it('memakai hari dan jam WIB dan mengabaikan yang batal', () => {
    // 2026-03-01 18.30 UTC adalah Senin 01.30 WIB.
    const sale = { status: 'lunas', date: '2026-03-01T18:30:00Z' };
    const busy = busyHours([
      sale,
      sale,
      { ...sale, status: 'batal' },
      { status: 'lunas', date: '2026-03-04T12:00:00+07:00' },
    ]);
    expect(busy.grid[0][1]).toBe(2);
    expect(busy.peak).toEqual({ day: 0, hour: 1, count: 2 });
    expect([busy.from, busy.to]).toEqual([1, 12]);
  });
  it('kosong tetap punya rentang', () =>
    expect(busyHours([])).toMatchObject({
      max: 0,
      from: 0,
      to: 23,
      peak: null,
    }));
});

describe('porsi', () => {
  it('menggabung sisanya dan jumlahnya tetap utuh', () => {
    const rows = [50, 20, 10, 8, 6, 4, 2].map((value, i) => ({
      label: `m${i}`,
      value,
    }));
    const list = parts(rows);
    expect(list).toHaveLength(6);
    expect(list[5]).toMatchObject({ label: 'Lainnya', value: 6, color: null });
    expect(list.reduce((n, p) => n + p.value, 0)).toBe(100);
  });
  it('tidak ada bagian bila semuanya nol', () =>
    expect(parts([{ label: 'a', value: 0 }])).toEqual([]));
});

it('kalimat ringkasan hanya menyebut yang terjadi', () => {
  expect(
    highlights({ total: 0, before: 0, busy: busyHours([]), days: 7 }),
  ).toEqual([]);
  expect(
    highlights({
      total: 80,
      before: 100,
      busy: busyHours([]),
      best: { label: 'Kopi', value: 3 },
      days: 7,
    }),
  ).toEqual([
    'Penjualan turun 20% dari 7 hari sebelumnya.',
    'Kopi paling laku, 3 terjual.',
  ]);
});
