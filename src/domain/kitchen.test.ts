import { describe, expect, it } from 'vitest';
import { ticketLines } from './kitchen';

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
