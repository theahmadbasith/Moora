import { describe, expect, it } from 'vitest';
import { activeDays, daysLeftText, restockList, shoppingText } from './restock';

const product = (id: string, stock: number, extra: object = {}) => ({
  id,
  name: id,
  stock,
  hpp: 1_000,
  unit: 'botol',
  ...extra,
});

describe('perkiraan habis', () => {
  it('dari rata-rata terjual per hari', () => {
    const [row] = restockList(
      [product('susu', 10)],
      [
        { productId: 'susu', quantity: 20 },
        { productId: 'susu', quantity: 15 },
      ],
      7,
      7,
    );
    expect(row).toMatchObject({
      daily: 5,
      daysLeft: 2,
      need: 25,
      cost: 25_000,
      urgency: 'segera',
    });
    expect(daysLeftText(row)).toBe('Cukup 2 hari');
  });
  it('yang habis paling atas, lalu yang paling cepat habis', () => {
    const sold = ['cepat', 'lambat'].map((productId) => ({
      productId,
      quantity: 7,
    }));
    const rows = restockList(
      [
        product('diam', 5),
        product('lambat', 50),
        product('cepat', 2),
        product('kosong', 0),
      ],
      sold,
      7,
      7,
    );
    expect(rows.map((row) => row.id)).toEqual([
      'kosong',
      'cepat',
      'lambat',
      'diam',
    ]);
    expect(daysLeftText(rows[0])).toBe('Sudah habis');
    expect(daysLeftText(rows[3])).toBe('Belum ada penjualan');
  });
  it('stok minus tidak membuat belanjaan berlebih', () => {
    const [row] = restockList(
      [product('teh', -4)],
      [{ productId: 'teh', quantity: 7 }],
      7,
      7,
    );
    expect(row).toMatchObject({ need: 7, urgency: 'habis' });
  });
  it('batas stok pemilik dijaga walau barangnya jarang laku', () => {
    const [row] = restockList([product('gula', 1)], [], 7, 7, () => 6);
    expect(row).toMatchObject({ need: 5, urgency: 'aman', daysLeft: null });
  });
  it('barang yang stoknya tidak dihitung dilewati', () => {
    expect(
      restockList([product('kopi', 0, { trackStock: false })], [], 7, 7),
    ).toEqual([]);
  });
});

describe('hari pembagi', () => {
  const range = { from: '2026-03-01', to: '2026-03-14' };
  it('toko baru dihitung sejak penjualan pertamanya', () => {
    expect(activeDays(['2026-03-12T17:00:00Z'], range, 14)).toBe(2);
  });
  it('tidak pernah kurang dari satu atau lebih dari rentangnya', () => {
    expect(activeDays(['2026-03-14T16:00:00Z'], range, 14)).toBe(1);
    expect(activeDays(['2026-03-01T01:00:00Z'], range, 14)).toBe(14);
    expect(activeDays([], range, 14)).toBe(14);
    expect(activeDays(['2026-02-01T01:00:00Z'], range, 14)).toBe(14);
  });
});

describe('daftar belanja', () => {
  it('bernomor dan melewatkan yang nol', () => {
    expect(
      shoppingText(
        'Pusat',
        [
          { name: 'Susu', unit: 'botol', quantity: 1_200 },
          { name: 'Gula', unit: 'kg', quantity: 0 },
          { name: 'Teh', unit: 'pak', quantity: 2 },
        ],
        '2 Januari 2027',
      ),
    ).toBe(
      '*Daftar belanja Pusat*\n2 Januari 2027\n\n1. Susu: 1.200 botol\n2. Teh: 2 pak',
    );
  });
});
