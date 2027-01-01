import { expect, it } from 'vitest';
import {
  customersOf,
  favouriteItems,
  inGroup,
  sortCustomers,
  type CustomerOrder,
} from './customers';

const NOW = new Date('2027-01-31T12:00:00+07:00').getTime();
const order = (
  customerName: string,
  date: string,
  total: number,
): CustomerOrder => ({
  customerName,
  date: `${date}T10:00:00+07:00`,
  total,
  status: 'lunas',
});
const all = customersOf([
  order('Budi', '2027-01-30', 20_000),
  order('Budi', '2027-01-20', 20_000),
  order('Budi', '2027-01-10', 20_000),
  order('Ani', '2026-12-01', 100_000),
  order('Cici', '2027-01-29', 5_000),
]);
const names = (list: { name: string }[]) => list.map((row) => row.name);

it('pelanggan dikelompokkan menurut kunjungannya', () => {
  expect(names(all.filter((row) => inGroup(row, 'langganan', NOW)))).toEqual([
    'Budi',
  ]);
  expect(names(all.filter((row) => inGroup(row, 'baru', NOW)))).toEqual([
    'Ani',
    'Cici',
  ]);
  expect(names(all.filter((row) => inGroup(row, 'lama', NOW)))).toEqual([
    'Ani',
  ]);
  expect(all.filter((row) => inGroup(row, 'semua', NOW))).toHaveLength(3);
});
it('urutan daftar mengikuti pilihan dan tidak mengubah daftar asal', () => {
  const before = names(all);
  expect(names(sortCustomers(all, 'belanja'))).toEqual(['Ani', 'Budi', 'Cici']);
  expect(names(sortCustomers(all, 'sering'))[0]).toBe('Budi');
  expect(names(sortCustomers(all, 'terakhir'))).toEqual([
    'Budi',
    'Cici',
    'Ani',
  ]);
  expect(names(sortCustomers(all, 'nama'))).toEqual(['Ani', 'Budi', 'Cici']);
  expect(names(all)).toEqual(before);
});
it('menu kesukaan dijumlahkan dari semua pesanan', () => {
  expect(
    favouriteItems([
      { productName: 'Latte', quantity: 1 },
      { productName: 'Teh', quantity: 2 },
      { productName: 'Latte', quantity: 3 },
    ]),
  ).toEqual([
    { name: 'Latte', count: 4 },
    { name: 'Teh', count: 2 },
  ]);
});
