import { expect, it } from 'vitest';
import { customersOf, phoneKey, validPhone } from './customers';

it('menyatukan pelanggan dari nomor WhatsApp dan memisahkan nama yang sama', () => {
  const o = { status: 'lunas', total: 10000, customerName: 'Budi' };
  const list = customersOf([
    { ...o, date: '2026-01-01', whatsapp: '0812-1' },
    { ...o, date: '2026-01-03', whatsapp: '+62 8121', customerName: 'Budi S' },
    { ...o, date: '2026-01-02' },
    { ...o, date: '2026-01-02', customerName: ' budi ' },
    { ...o, date: '2026-01-02', status: 'batal' },
    { ...o, date: '2026-01-02', customerName: '' },
  ]);
  expect(list.map((c) => [c.name, c.phone, c.spent, c.orders.length])).toEqual([
    ['Budi S', '628121', 20000, 2],
    ['Budi', '', 20000, 2],
  ]);
  expect(list[0].orders[0].date).toBe('2026-01-03');
});

it('mengenali nomor WhatsApp yang ditulis dengan berbagai cara', () => {
  expect(
    ['0812-3456-789', '+62 812 3456 789', '8123456789', '628123456789'].map(
      phoneKey,
    ),
  ).toEqual(Array(4).fill('628123456789'));
  expect(phoneKey('+81 90 1234 5678')).toBe('819012345678');
  expect([
    validPhone('08123456789'),
    validPhone('0812'),
    validPhone(''),
  ]).toEqual([true, false, false]);
});
