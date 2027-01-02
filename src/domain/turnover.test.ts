import { describe, expect, it } from 'vitest';
import type { ReportItem, ReportSale } from './report';
import { turnoverReport, turnoverRows } from './turnover';

const range = { from: '2027-01-01', to: '2027-01-10' };
const sale = (id: string, day: string, status = 'lunas'): ReportSale => ({
  id,
  status,
  date: `${day}T10:00:00+07:00`,
  total: 0,
  subtotal: 0,
  profit: 0,
});
const line = (order: string, productId: string, quantity: number) =>
  ({
    transactionId: order,
    productId,
    productName: productId,
    quantity,
    price: 0,
    hpp: 0,
    subtotal: 0,
  }) as ReportItem;
const move = (productId: string, quantity: number, day: string) => ({
  productId,
  quantity,
  date: `${day}T09:00:00+07:00`,
});
const product = (id: string, stock: number, extra = {}) => ({
  id,
  name: id,
  stock,
  hpp: 1_000,
  ...extra,
});
const first = (...args: Parameters<typeof turnoverRows>) =>
  turnoverRows(...args)[0];

describe('perputaran stok', () => {
  it('menghitung mundur stok awal dari sisa sekarang', () => {
    const row = first(
      range,
      [product('teh', 20)],
      [sale('1', '2027-01-01'), sale('2', '2027-01-05')],
      [line('1', 'teh', 10), line('2', 'teh', 20)],
      [move('teh', 10, '2027-01-03')],
      [],
    );
    // 40 di awal, masuk 10, terjual 30, sisa 20.
    expect(row).toMatchObject({
      start: 40,
      end: 20,
      average: 30,
      sold: 30,
      turns: 1,
      cost: 30_000,
      value: 20_000,
    });
  });

  it('mengeluarkan perubahan setelah periode', () => {
    const row = first(
      range,
      [product('teh', 5)],
      [sale('1', '2027-01-01'), sale('2', '2027-01-15')],
      [line('1', 'teh', 10), line('2', 'teh', 25)],
      [move('teh', 20, '2027-01-12')],
      [],
    );
    expect(row).toMatchObject({ sold: 10, end: 10, start: 20 });
  });

  it('pesanan batal tidak dihitung, yang belum dibayar sudah mengambil stok', () => {
    const row = first(
      range,
      [product('teh', 10)],
      [
        sale('1', '2027-01-02', 'batal'),
        sale('2', '2027-01-02', 'belum lunas'),
      ],
      [line('1', 'teh', 99), line('2', 'teh', 4)],
      [],
      [move('teh', 1, '2027-01-03')],
    );
    expect(row).toMatchObject({ sold: 0, start: 15, end: 10, pace: 'diam' });
  });

  it.each([
    [0, 10, 'habis'],
    [5, 10, 'cepat'],
    [20, 10, 'normal'],
    [200, 10, 'lambat'],
    [5, 0, 'diam'],
  ])('sisa %i dengan terjual %i disebut %s', (stock, sold, pace) => {
    const row = first(
      range,
      [product('teh', stock)],
      [sale('1', '2027-01-01')],
      sold ? [line('1', 'teh', sold)] : [],
      [],
      [],
    );
    expect(row.pace).toBe(pace);
  });

  it('melewati barang yang stoknya tidak dihitung', () => {
    expect(
      turnoverRows(
        range,
        [product('jasa', 0, { trackStock: false })],
        [],
        [],
        [],
        [],
      ),
    ).toEqual([]);
  });

  it('yang modalnya diam paling besar tampil lebih dulu', () => {
    const rows = turnoverRows(
      range,
      [product('a', 5), product('b', 50), product('c', 3)],
      [sale('1', '2027-01-01')],
      [line('1', 'c', 10)],
      [],
      [],
    );
    expect(rows.map((row) => row.name)).toEqual(['b', 'a', 'c']);
    const doc = turnoverReport({ place: 'A', ...range }, rows);
    expect(
      doc.facts.find((fact) => fact.label === 'Modal lambat dan tidak bergerak')
        ?.value,
    ).toBe(55_000);
  });

  it('tanpa data tidak menghasilkan angka rusak', () => {
    const doc = turnoverReport({ place: 'A', ...range }, []);
    expect(doc.facts.every((fact) => Number.isFinite(fact.value))).toBe(true);
  });
});
