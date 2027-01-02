import { describe, expect, it } from 'vitest';
import { archiveMonths, expandArchive } from './archive';

const doc = {
  outlet_id: 'pusat',
  date: '2026-09-05',
  method_id: '1',
  method_name: 'Tunai',
  cashiers: ['Kasir Zona'],
  goods: JSON.stringify([
    ['10', 'Lemon Tea', 6000, 2500],
    ['11', 'Americano', 5000, 1824],
  ]),
  orders: JSON.stringify([
    [
      'CS/1',
      '00:10:00',
      0,
      [
        [0, 2],
        [1, 1],
      ],
    ],
  ]),
};

describe('arsip penjualan', () => {
  it('membuka transaksi lengkap dengan total, laba, dan waktunya', () => {
    const [sale] = expandArchive(doc);
    expect(sale).toMatchObject({
      archived: true,
      total: 17000,
      profit: 17000 - 5000 - 1824,
      status: 'lunas',
      cashierName: 'Kasir Zona',
      paymentMethodId: '1',
      date: '2026-09-04T17:10:00.000Z',
    });
    expect(sale.items).toHaveLength(2);
    expect(sale.items?.[0]).toMatchObject({
      productId: '10',
      quantity: 2,
      subtotal: 12000,
    });
  });

  it('hanya membuka bulan yang beririsan dengan arsip', () => {
    const months = (from: string, to: string) =>
      archiveMonths({ from, to }, '2026-02-07', '2027-01-01');
    expect(months('2026-11-20', '2027-01-15')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(months('2026-01-01', '2026-02-10')).toEqual(['2026-02']);
    expect(months('2027-01-02', '2027-01-31')).toEqual([]);
    expect(months('2025-01-01', '2025-12-31')).toEqual([]);
    expect(
      archiveMonths({ from: '2026-01-01', to: '2026-12-31' }, null, null),
    ).toEqual([]);
  });
});
