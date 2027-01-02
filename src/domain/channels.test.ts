import { describe, expect, it } from 'vitest';
import { cartTotals, type CartLine } from './cart';
import {
  channelEarning,
  extraPrice,
  menuPrice,
  presetPrice,
  priceList,
  soldIn,
  tidyItems,
  type ChannelSettings,
} from './channels';

const settings: ChannelSettings = {
  gofood: {
    enabled: true,
    markup: 20,
    commission: 20,
    items: [
      {
        id: 'latte',
        price: 30_000,
        extras: [{ group: 'Ukuran', option: 'Besar', price: 7_000 }],
      },
      { id: 'roti', off: true },
    ],
  },
};
const list = priceList(settings, 'gofood');
const latte = { id: 'latte', name: 'Latte', price: 20_000, hpp: 8_000 };
const besar = { groupName: 'Ukuran', optionName: 'Besar', price: 5_000 };
const panas = { groupName: 'Suhu', optionName: 'Panas', price: 1_000 };
const line = (part: Partial<CartLine> = {}): CartLine => ({
  key: 'a',
  product: latte,
  qty: 1,
  variants: [],
  notes: '',
  discountType: null,
  discountValue: 0,
  ...part,
});

describe('harga ojek online', () => {
  it('memakai harga khusus, sisanya mengikuti kenaikan otomatis', () => {
    expect(menuPrice(latte, list)).toBe(30_000);
    expect(menuPrice({ id: 'teh', price: 10_000 }, list)).toBe(12_000);
    expect(extraPrice('latte', besar, list)).toBe(7_000);
    expect(extraPrice('latte', panas, list)).toBe(1_200);
  });
  it('harga di outlet tidak berubah', () => {
    const normal = priceList(settings, null);
    expect(menuPrice(latte, normal)).toBe(20_000);
    expect(extraPrice('latte', besar, normal)).toBe(5_000);
    expect(soldIn('roti', normal)).toBe(true);
  });
  it('tambahan varian boleh digratiskan di aplikasi', () => {
    const free = priceList(
      {
        gofood: {
          ...settings.gofood!,
          items: [
            {
              id: 'latte',
              extras: [{ group: 'Ukuran', option: 'Besar', price: 0 }],
            },
          ],
        },
      },
      'gofood',
    );
    expect(extraPrice('latte', besar, free)).toBe(0);
  });
  it('menu yang dimatikan hanya hilang di aplikasinya', () => {
    expect(soldIn('roti', list)).toBe(false);
    expect(soldIn('roti', priceList(settings, 'grabfood'))).toBe(true);
  });
  it('total keranjang memakai harga menu dan varian aplikasinya', () => {
    expect(
      cartTotals([line({ qty: 2, variants: [besar] })], null, 0, list),
    ).toMatchObject({ subtotal: 74_000, total: 74_000, profit: 58_000 });
  });
  it('bill tersimpan tidak ikut berubah', () => {
    expect(cartTotals([line({ locked: true })], null, 0, list).total).toBe(
      20_000,
    );
  });
});

describe('atur sekaligus', () => {
  it.each([
    ['naik', 'percentage', 15, 15_000, 17_300],
    ['naik', 'nominal', 2_500, 15_000, 17_500],
    ['turun', 'percentage', 10, 15_000, 13_500],
    ['turun', 'nominal', 20_000, 15_000, 100],
  ] as const)(
    '%s %s %i dari %i menjadi %i',
    (direction, type, value, from, to) =>
      expect(presetPrice(from, { direction, type, value })).toBe(to),
  );
  it('memperkirakan uang yang diterima setelah komisi', () => {
    expect(channelEarning(30_000, 20, 8_000)).toEqual({
      received: 24_000,
      profit: 16_000,
    });
    expect(channelEarning(10_000, 25, 8_000).profit).toBe(-500);
  });
  it('membuang aturan kosong sebelum disimpan', () => {
    expect(
      tidyItems([
        { id: 'a', price: null, off: false, extras: [] },
        { id: 'b', off: true },
        { id: 'c', price: 5_000, off: false },
      ]),
    ).toEqual([
      { id: 'b', off: true },
      { id: 'c', price: 5_000 },
    ]);
  });
});
