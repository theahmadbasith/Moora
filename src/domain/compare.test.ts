import { describe, expect, it } from 'vitest';
import {
  boughtTogether,
  outletReport,
  outletRows,
  productMoves,
} from './compare';
import type { ReportItem, ReportSale } from './report';

const sale = (id: string, part: Partial<ReportSale> = {}): ReportSale => ({
  id,
  status: 'lunas',
  date: '2027-01-04T12:00:00+07:00',
  total: 11_000,
  subtotal: 10_000,
  profit: 4_000,
  outletId: 'a',
  ...part,
});
const line = (order: string, productId: string, quantity = 1) =>
  ({
    transactionId: order,
    productId,
    productName: productId,
    quantity,
    price: 0,
    hpp: 0,
    subtotal: 0,
  }) as ReportItem;
const outlets = [
  { id: 'a', name: 'Pusat' },
  { id: 'b', name: 'Cabang' },
  { id: 'c', name: 'Baru' },
];

describe('perbandingan outlet', () => {
  const rows = outletRows(
    outlets,
    [
      sale('1'),
      sale('2', { outletId: 'b', total: 50_000 }),
      sale('3', { status: 'batal' }),
    ],
    [sale('0', { total: 5_500 })],
    [line('1', 'kopi', 2), line('2', 'teh')],
  );
  it('mengurutkan dari penjualan terbesar dan menampilkan yang kosong', () => {
    expect(rows.map((row) => row.name)).toEqual(['Cabang', 'Pusat', 'Baru']);
    expect(rows[2]).toMatchObject({
      sales: 0,
      average: 0,
      margin: 0,
      peak: '-',
      best: '-',
    });
  });
  it('menghitung margin dari penjualan bersih, bukan dari total berpajak', () => {
    expect(rows[1]).toMatchObject({
      margin: 40,
      before: 5_500,
      voids: 1,
      best: 'kopi',
      peak: '12.00 sampai 13.00',
    });
  });
  it('merangkum semuanya di laporan', () => {
    const doc = outletReport(
      { place: 'Semua', from: '2027-01-04', to: '2027-01-04' },
      rows,
    );
    const fact = (label: string) =>
      doc.facts.find((row) => row.label === label)?.value;
    expect(fact('Penjualan semua outlet')).toBe(61_000);
    expect(fact('Outlet tanpa penjualan')).toBe(1);
  });
});

describe('perubahan menu', () => {
  const moves = productMoves(
    [sale('2')],
    [line('2', 'kopi', 6), line('2', 'baru', 2), line('2', 'tetap', 1)],
    [sale('1'), sale('x', { status: 'batal' })],
    [
      line('1', 'kopi', 3),
      line('1', 'teh', 5),
      line('1', 'tetap', 1),
      line('x', 'teh', 90),
    ],
  );
  it('mengurutkan dari perubahan terbesar dan membuang yang tetap', () => {
    expect(moves.map((row) => [row.name, row.gap, row.percent])).toEqual([
      ['teh', -5, -100],
      ['kopi', 3, 100],
      ['baru', 2, null],
    ]);
  });
});

describe('sering dibeli bersama', () => {
  it('menghitung pesanan, bukan porsi, dan mengabaikan kebetulan', () => {
    const pairs = boughtTogether(
      [sale('1'), sale('2'), sale('3'), sale('4', { status: 'batal' })],
      [
        line('1', 'kopi', 9),
        line('1', 'roti'),
        line('2', 'roti'),
        line('2', 'kopi'),
        line('3', 'kopi'),
        line('3', 'teh'),
        line('4', 'kopi'),
        line('4', 'roti'),
      ],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      names: ['kopi', 'roti'],
      count: 2,
      percent: 100,
    });
  });
  it('dua baris menu yang sama bukan pasangan', () => {
    const rows = [line('1', 'kopi'), line('1', 'kopi')];
    expect(boughtTogether([sale('1')], rows)).toEqual([]);
  });
});
