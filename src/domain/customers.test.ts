import { expect, it } from 'vitest';
import { customersOf } from './customers';

it('menyatukan pelanggan dari nomor WhatsApp dan memisahkan nama yang sama', () => {
  const o = { status: 'lunas', total: 10000, customerName: 'Budi' };
  const list = customersOf([
    { ...o, date: '2026-01-01', whatsapp: '0812-1' }, { ...o, date: '2026-01-03', whatsapp: '+62 8121', customerName: 'Budi S' },
    { ...o, date: '2026-01-02' }, { ...o, date: '2026-01-02', customerName: ' budi ' }, { ...o, date: '2026-01-02', status: 'batal' },
    { ...o, date: '2026-01-02', customerName: '' },
  ]);
  expect(list.map(c => [c.name, c.phone, c.spent, c.orders.length])).toEqual([['Budi S', '628121', 20000, 2], ['Budi', '', 20000, 2]]);
  expect(list[0].orders[0].date).toBe('2026-01-03');
});
