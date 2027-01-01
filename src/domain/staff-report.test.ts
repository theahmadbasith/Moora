import { describe, expect, it } from 'vitest';
import type { ReportItem, ReportSale } from './report';
import { cashGaps, staffReport, staffRows } from './staff-report';

const range = { from: '2026-03-01', to: '2026-03-02' };
const sale = (
  id: string,
  extra: Partial<ReportSale> & { source?: string } = {},
): ReportSale & { source?: string } => ({
  id,
  status: 'lunas',
  total: 20_000,
  subtotal: 20_000,
  profit: 10_000,
  date: '2026-03-01T05:00:00Z',
  cashierName: 'Ani',
  ...extra,
});
const items: ReportItem[] = ['1', '1', '2'].map((transactionId) => ({
  transactionId,
  productId: 'kopi',
  productName: 'Kopi',
  quantity: 2,
  price: 5_000,
  hpp: 1_000,
  subtotal: 10_000,
}));

describe('kinerja kasir', () => {
  it('menjumlahkan penjualan, porsi, dan hari masuk', () => {
    const [ani] = staffRows(
      [
        sale('1'),
        sale('2', { total: 40_000, discountAmount: 5_000 }),
        // 2 Maret pukul 01.00 WIB masih 1 Maret menurut UTC.
        sale('3', { date: '2026-03-01T18:00:00Z' }),
      ],
      items,
    );
    expect(ani).toMatchObject({
      name: 'Ani',
      orders: 3,
      sales: 80_000,
      average: 26_667,
      items: 6,
      perOrder: 2,
      discount: 5_000,
      days: 2,
    });
  });
  it('pembatalan dicatat atas nama yang membatalkan', () => {
    const rows = staffRows(
      [sale('1'), sale('2', { status: 'batal', voidedBy: 'Budi' })],
      [],
    );
    expect(rows.find((row) => row.name === 'Ani')?.voids).toBe(0);
    expect(rows.find((row) => row.name === 'Budi')).toMatchObject({
      orders: 0,
      average: 0,
      voids: 1,
      voidTotal: 20_000,
    });
  });
  it('pesanan pelanggan sendiri tidak dihitung sebagai kasir tanpa nama', () => {
    const rows = staffRows(
      [
        sale('1', { cashierName: undefined, source: 'self_order' }),
        sale('2', { cashierName: ' ' }),
      ],
      [],
    );
    expect(rows.map((row) => row.name).sort()).toEqual([
      'Self order',
      'Tanpa nama',
    ]);
  });
  it('bill yang belum dibayar belum menjadi penjualan siapa pun', () => {
    expect(staffRows([sale('1', { status: 'belum lunas' })], [])).toEqual([]);
  });
});

describe('selisih uang laci', () => {
  const shift = {
    status: 'closed',
    openedAt: '2026-03-01T01:00:00Z',
    closedAt: '2026-03-01T10:00:00Z',
    openedBy: 'Ani',
    closedBy: 'Budi',
    outletName: 'Pusat',
    expectedCash: 100_000,
    countedCash: 95_000,
  };
  it('mencatat yang kurang dan lebih, melewatkan yang pas', () => {
    const gaps = cashGaps(
      [
        shift,
        { ...shift, countedCash: 100_000 },
        { ...shift, countedCash: 101_000, closedBy: undefined },
      ],
      range,
    );
    expect(gaps.map((gap) => [gap.name, gap.gap])).toEqual([
      ['Budi', -5_000],
      ['Ani', 1_000],
    ]);
  });
  it('shift yang masih buka dan di luar periode tidak ikut', () => {
    expect(
      cashGaps(
        [
          { ...shift, status: 'open', closedAt: undefined },
          { ...shift, closedAt: '2026-03-09T10:00:00Z' },
        ],
        range,
      ),
    ).toEqual([]);
  });
  it('laporan menjumlahkan uang yang kurang saja', () => {
    const { doc } = staffReport(
      { place: 'Pusat', ...range },
      [sale('1'), sale('2', { date: '2026-04-01T05:00:00Z' })],
      items,
      [shift, { ...shift, countedCash: 110_000 }],
    );
    const fact = (label: string) =>
      doc.facts.find((entry) => entry.label === label)?.value;
    expect(fact('Transaksi')).toBe(1);
    expect(fact('Uang laci kurang')).toBe(5_000);
  });
});
