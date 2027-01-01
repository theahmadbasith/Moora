import { describe, expect, it, vi } from 'vitest';
import { stockView } from './stock';
vi.mock('@/lib/firebase', () => ({ db: {} }));

const products = [
  { id: 1, name: 'Teh', stock: 99 },
  { id: 2, name: 'Kopi', stock: 7 },
] as any[];
const rows = [
  { outletId: 'a', productId: '1', isActive: true, price: null, stock: 4 },
  { outletId: 'b', productId: '1', isActive: true, price: null, stock: 6 },
];

describe('stockView', () => {
  it('uses the outlet stock and only the products that outlet carries', () => {
    const v = stockView(products, rows, 'a');
    expect(v.place).toBe('outlet');
    expect(v.products.map((p) => [p.id, p.stock])).toEqual([[1, 4]]);
  });
  it('keeps catalog stock for an outlet without its own menu', () => {
    const v = stockView(products, rows, 'c');
    expect(v.place).toBe('catalog');
    expect(v.products.map((p) => p.stock)).toEqual([99, 7]);
  });
  it('sums outlets when no outlet is chosen', () => {
    expect(stockView(products, rows).products.map((p) => p.stock)).toEqual([
      10, 7,
    ]);
  });
});
