// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { expectedCash, receivedByMethod, salesSeries, summarize, type Sale } from './sales';

const isCash = (id: string) => id === 'cash';
const sale = (o: Partial<Sale>): Sale => ({ id: '1', status: 'lunas', total: 12000, profit: 5000, date: '2026-12-30T03:00:00Z', payments: [{ methodId: 'cash', amount: 20000 }], change: 8000, outletId: 'a', cashierName: 'Ani', ...o });

describe('sales', () => {
  it('takes change out of cash only', () => {
    const split = sale({ payments: [{ methodId: 'cash', amount: 10000 }, { methodId: 'qris', amount: 5000 }], change: 3000 });
    expect(receivedByMethod(split, isCash).map(p => p.amount)).toEqual([7000, 5000]);
  });
  it('makes payment methods add up to sales and leaves voids out', () => {
    const r = summarize([sale({}), sale({ id: '2', status: 'batal', total: 9000 }), sale({ id: '3', status: 'belum lunas' })],
      id => (id === '1' ? [{ productId: 't', productName: 'Teh', quantity: 2, subtotal: 12000 }] : []),
      { categoryOf: () => 'Minuman', methodName: () => undefined, isCash });
    expect(r).toMatchObject({ total: 12000, count: 1, average: 12000, voidTotal: 9000 });
    expect(r.methods[0].value).toBe(12000);
    expect(r.products[0]).toMatchObject({ label: 'Teh', value: 2, count: 12000 });
  });
  it('fills empty days and uses the Jakarta day', () => {
    const rows = salesSeries([sale({ date: '2026-12-29T17:30:00Z' })], 7, new Date('2026-12-30T05:00:00Z'));
    expect(rows).toHaveLength(7);
    expect(rows[6]).toMatchObject({ label: '30/12', total: 12000 });
    expect(salesSeries([sale({})], 1)[10].total).toBe(12000);
  });
  it('counts only cash received during the shift', () => {
    const sales = [sale({ closedAt: '2026-12-30T04:00:00Z' }), sale({ closedAt: '2026-12-30T01:00:00Z' }), sale({ closedAt: '2026-12-30T04:00:00Z', payments: [{ methodId: 'qris', amount: 12000 }], change: 0 })];
    expect(expectedCash(100000, sales, '2026-12-30T02:00:00Z', undefined, isCash)).toBe(112000);
  });
});
