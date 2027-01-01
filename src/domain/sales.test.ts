// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  receivedByMethod,
  salesChart,
  summarize,
  trendChart,
  type Sale,
} from './sales';

const isCash = (id: string) => id === 'cash';
const sale = (o: Partial<Sale>): Sale => ({
  id: '1',
  status: 'lunas',
  total: 12000,
  profit: 5000,
  date: '2026-12-30T03:00:00Z',
  payments: [{ methodId: 'cash', amount: 20000 }],
  change: 8000,
  outletId: 'a',
  cashierName: 'Ani',
  ...o,
});

describe('sales', () => {
  it('takes change out of cash only', () => {
    const split = sale({
      payments: [
        { methodId: 'cash', amount: 10000 },
        { methodId: 'qris', amount: 5000 },
      ],
      change: 3000,
    });
    expect(receivedByMethod(split, isCash).map((p) => p.amount)).toEqual([
      7000, 5000,
    ]);
  });
  it('makes payment methods add up to sales and leaves voids out', () => {
    const r = summarize(
      [
        sale({}),
        sale({ id: '2', status: 'batal', total: 9000 }),
        sale({ id: '3', status: 'belum lunas' }),
      ],
      (id) =>
        id === '1'
          ? [
              {
                productId: 't',
                productName: 'Teh',
                quantity: 2,
                subtotal: 12000,
              },
            ]
          : [],
      { categoryOf: () => 'Minuman', methodName: () => undefined, isCash },
    );
    expect(r).toMatchObject({
      total: 12000,
      count: 1,
      average: 12000,
      voidTotal: 9000,
    });
    expect(r.methods[0].value).toBe(12000);
    expect(r.products[0]).toMatchObject({
      label: 'Teh',
      value: 2,
      count: 12000,
    });
  });
  it('fills empty days and uses the Jakarta day', () => {
    const chart = salesChart(
      [sale({ date: '2026-12-29T17:30:00Z' })],
      7,
      new Date('2026-12-30T05:00:00Z'),
    );
    expect(chart.labels).toHaveLength(7);
    expect([
      chart.labels[6],
      chart.series[0].values[6],
      chart.notes![6],
    ]).toEqual(['30/12', 12000, '1 transaksi']);
    expect(salesChart([sale({})], 1).series[0].values[10]).toBe(12000);
  });
  it('compares the five best sellers over time and skips voids', () => {
    const item = (productName: string, subtotal: number) => ({
      productId: productName,
      productName,
      quantity: 1,
      subtotal,
    });
    const items: Record<string, ReturnType<typeof item>[]> = {
      1: ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => item(n, 6 - i)),
      2: [item('f', 99)],
    };
    const chart = trendChart(
      'Menu',
      [sale({}), sale({ id: '2', status: 'batal' })],
      (id) => items[id],
      (i) => i.productName,
      1,
    );
    expect(chart.series.map((s) => s.name)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(chart.series[0].values[10]).toBe(6);
  });
});
