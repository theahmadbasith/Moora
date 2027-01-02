import { describe, expect, it } from 'vitest';
import { ticketLines, cookTotals, urgencyOf } from './kitchen';

const line = (productId: string, quantity: number, notes = '') => ({
  productId,
  productName: productId,
  quantity,
  notes,
});
describe('tiket dapur otomatis', () => {
  it('pesanan baru dicetak lengkap', () => {
    const t = ticketLines([line('kopi', 2), line('roti', 1)], undefined);
    expect(t.lines.map((l) => l.quantity)).toEqual([2, 1]);
    expect(t.extra).toBe(false);
  });
  it('hanya tambahan yang keluar saat pesanan diubah', () => {
    const first = ticketLines([line('kopi', 2)], undefined);
    const next = ticketLines(
      [line('kopi', 3), line('kopi', 1, 'tanpa gula')],
      first.printed,
    );
    expect(next.lines.map((l) => [l.quantity, l.notes])).toEqual([
      [1, ''],
      [1, 'tanpa gula'],
    ]);
    expect(next.extra).toBe(true);
    expect(
      ticketLines(
        [line('kopi', 3), line('kopi', 1, 'tanpa gula')],
        next.printed,
      ).lines,
    ).toEqual([]);
  });
  it('baris yang sama di dua tempat tidak saling menghapus', () => {
    const first = ticketLines([line('kopi', 1), line('kopi', 1)], undefined);
    expect(first.printed).toEqual({ 'kopi||': 2 });
    expect(
      ticketLines([line('kopi', 1), line('kopi', 2)], first.printed).lines.map(
        (l) => l.quantity,
      ),
    ).toEqual([1]);
  });
});

describe('ringkasan masak', () => {
  const line = (
    transactionId: string,
    productName: string,
    quantity: number,
    optionName?: string,
  ) => ({
    transactionId,
    productName,
    quantity,
    selectedVariants: optionName ? [{ optionName }] : [],
  });
  it('menjumlahkan menu yang sama dari banyak pesanan', () => {
    expect(
      cookTotals([
        line('a', 'Mi Goreng', 1),
        line('b', 'Mi Goreng', 2),
        line('b', 'Teh', 1),
      ]),
    ).toEqual([
      { name: 'Mi Goreng', variant: '', quantity: 3, orders: 2 },
      { name: 'Teh', variant: '', quantity: 1, orders: 1 },
    ]);
  });
  it('memisahkan varian yang cara masaknya berbeda', () => {
    expect(
      cookTotals([line('a', 'Mi', 1, 'Pedas'), line('a', 'Mi', 1, 'Biasa')]),
    ).toHaveLength(2);
  });
  it('menandai tiket yang terlalu lama menunggu', () => {
    expect([0, 9, 10, 19, 20, 90].map(urgencyOf)).toEqual([
      'baru',
      'baru',
      'perlu-cepat',
      'perlu-cepat',
      'terlambat',
      'terlambat',
    ]);
  });
});
