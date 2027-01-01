import { expect, it } from 'vitest';
import { lowStock } from './menu';

it('stok menipis memakai batas tiap outlet, dan batas bawaan untuk stok bersama', () => {
  const products = [
    { id: 'a', name: 'Susu', stock: 4 },
    { id: 'b', name: 'Gula', stock: 50 },
    { id: 'c', name: 'Jasa', stock: 0, trackStock: false },
  ];
  const row = (
    productId: string,
    stock: number,
    minStock: number,
    isActive = true,
  ) => ({ outletId: 'x', productId, stock, minStock, isActive, price: null });
  const outlets = [{ id: 'x', name: 'Pusat' }];
  const settings = [row('a', 9, 10), row('b', 9, 5), row('c', 0, 5)];
  expect(
    lowStock(products, settings, outlets).map((r) => [
      r.product,
      r.outlet,
      r.stock,
    ]),
  ).toEqual([['Susu', 'Pusat', 9]]);
  expect(lowStock(products, [row('a', 0, 5, false)], outlets)).toEqual([]);
  expect(lowStock(products, [], outlets).map((r) => r.product)).toEqual([
    'Susu',
  ]);
});
