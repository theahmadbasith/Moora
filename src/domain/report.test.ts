import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysIn,
  inRange,
  presets,
  salesReport,
  stockReport,
  type ReportDoc,
} from './report';

const head = { place: 'Pusat', from: '2026-03-01', to: '2026-03-02' };
const fact = (d: ReportDoc, label: string) =>
  d.facts.find((f) => f.label === label)?.value;
const table = (d: ReportDoc, title: string) =>
  d.tables.find((t) => t.title === title)!;
const names = {
  outlet: () => 'Pusat',
  category: () => 'Minuman',
  expense: (id: string) => (id === 'g' ? 'Gas' : undefined),
  method: (id: string) => ({ t: 'Tunai', c: 'GoFood' })[id],
  isCash: (id: string) => id === 't',
  menu: [
    { id: 'kopi', name: 'Kopi' },
    { id: 'teh', name: 'Teh' },
  ],
};

describe('rentang laporan', () => {
  it('memakai tanggal WIB', () => {
    expect(inRange('2026-02-28T17:00:00Z', head)).toBe(true);
    expect(inRange('2026-03-02T17:00:00Z', head)).toBe(false);
    expect(inRange('rusak', head)).toBe(false);
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysIn(head)).toBe(2);
    expect(
      presets('2026-03-15').find((p) => p.label === 'Bulan ini')!.range,
    ).toEqual({ from: '2026-03-01', to: '2026-03-15' });
  });
});

describe('laporan penjualan', () => {
  const sale = {
    subtotal: 20000,
    profit: 12000,
    total: 22000,
    taxAmount: 2000,
    date: '2026-03-01T05:00:00Z',
    outletId: 'a',
  };
  const doc = salesReport(
    head,
    [
      {
        ...sale,
        id: '1',
        status: 'lunas',
        change: 3000,
        payments: [{ methodId: 't', amount: 25000 }],
      },
      {
        ...sale,
        id: '2',
        status: 'lunas',
        channel: 'gofood',
        channelCommission: 4400,
        payments: [{ methodId: 'c', amount: 22000 }],
      },
      {
        ...sale,
        id: '3',
        status: 'batal',
        receiptNumber: 'X3',
        voidReason: 'Salah',
        voidedBy: 'Budi',
      },
      { ...sale, id: '4', status: 'belum lunas' },
      { ...sale, id: '5', status: 'lunas', date: '2026-03-05T05:00:00Z' },
    ],
    ['1', '2', '3', '5'].map((transactionId) => ({
      transactionId,
      productId: 'kopi',
      productName: 'Kopi',
      quantity: 2,
      price: 10000,
      hpp: 4000,
      subtotal: 20000,
    })),
    [
      { amount: 5000, categoryId: 'g', date: '2026-03-02' },
      { amount: 9000, categoryId: 'g', date: '2026-04-02' },
    ],
    names,
  );

  it('laba rugi berurutan sampai laba bersih', () => {
    const t = table(doc, 'Laba rugi');
    expect(t.rows.map((r) => r.slice(0, 2))).toEqual([
      ['Harga menu terjual', 40000],
      ['Diskon', 0],
      ['Penjualan bersih', 40000],
      ['Harga modal', -11600],
      ['Laba kotor', 28400],
      ['Komisi ojek online', -4400],
      ['Gas', -5000],
    ]);
    expect(t.total).toEqual(['Laba bersih', 19000, 47.5]);
  });
  it('menu yang tidak laku muncul di paling jarang terjual', () => {
    expect(table(doc, 'Paling jarang terjual').rows).toEqual([
      ['Teh', 0, 0],
      ['Kopi', 4, 40000],
    ]);
  });
  it('laba bersih dikurangi komisi dan pengeluaran pada rentang itu', () => {
    expect(fact(doc, 'Penjualan')).toBe(44000);
    expect(fact(doc, 'Laba bersih')).toBe(24000 - 5000);
    expect(fact(doc, 'Laba kotor')).toBe(24000 + 4400);
    expect(fact(doc, 'Nilai dibatalkan')).toBe(22000);
  });
  it('uang tunai tidak menghitung kembalian dan ojek online terpisah', () => {
    expect(table(doc, 'Metode pembayaran').rows).toContainEqual([
      'Tunai',
      1,
      22000,
      50,
    ]);
    expect(table(doc, 'Asal pesanan').rows).toContainEqual([
      'GoFood',
      1,
      22000,
      4400,
    ]);
  });
  it('menu dari pesanan batal dan di luar rentang tidak dihitung', () => {
    expect(table(doc, 'Menu terjual').rows).toEqual([
      ['Kopi', 4, 40000, 24000, 60],
    ]);
    expect(table(doc, 'Pembatalan').rows).toEqual([
      ['X3', 'Salah', 'Budi', 22000],
    ]);
  });
});

it('laporan stok menghitung masuk, keluar, dan nilainya', () => {
  const doc = stockReport(
    head,
    [
      { id: 1, name: 'Susu', stock: 3, hpp: 1000 },
      { id: 2, name: 'Gula', stock: -1, hpp: 500 },
    ],
    [
      {
        productId: 1,
        quantity: 5,
        totalPrice: 5000,
        date: '2026-03-01T05:00:00Z',
      },
    ],
    [
      {
        productId: '1',
        quantity: 2,
        reason: 'rusak',
        date: '2026-03-02T05:00:00Z',
      },
    ],
    [{ key: 'g', product: 'Gula', outlet: 'Pusat', stock: -1, unit: 'kg' }],
  );
  expect(doc.charts![0].series.map((s) => s.values)).toEqual([
    [5, 0],
    [0, 2],
  ]);
  expect(fact(doc, 'Nilai stok sekarang')).toBe(3000);
  expect(fact(doc, 'Stok habis')).toBe(1);
  expect(table(doc, 'Semua barang').rows[1]).toEqual(['Susu', 5, 2, 3, 3000]);
});
