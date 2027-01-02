import { describe, expect, it } from 'vitest';
import {
  cartTotals,
  refreshLines,
  voucherProblem,
  voucherRule,
  type CartLine,
} from './cart';
import { applyPriceRules, type PriceRule } from './price-rule';
import { priceList } from './channels';

const latte = {
  id: 'latte',
  name: 'Latte',
  price: 20_000,
  hpp: 8_000,
  variants: [{ name: 'Ukuran', options: [{ name: 'Besar', price: 4_000 }] }],
};
type Menu = typeof latte & { normalPrice?: number };
const line = (part: Partial<CartLine<Menu>> = {}): CartLine<Menu> => ({
  key: 'a',
  product: latte,
  qty: 2,
  variants: [{ groupName: 'Ukuran', optionName: 'Besar', price: 4_000 }],
  notes: '',
  discountType: null,
  discountValue: 0,
  ...part,
});

describe('keranjang mengikuti harga menu', () => {
  it('tidak berubah bila harganya sama', () => {
    const lines = [line()];
    expect(refreshLines(lines, [{ ...latte }])).toBe(lines);
  });

  it('memakai harga, modal, dan harga varian yang baru', () => {
    const next = refreshLines(
      [line()],
      [
        {
          ...latte,
          price: 22_000,
          hpp: 9_000,
          variants: [
            { name: 'Ukuran', options: [{ name: 'Besar', price: 5_000 }] },
          ],
        },
      ],
    );
    expect(cartTotals(next, null, 10)).toEqual({
      subtotal: 54_000,
      discount: 0,
      net: 54_000,
      tax: 5_400,
      total: 59_400,
      profit: 36_000,
    });
  });

  it('harga terjadwal masuk saat mulai dan kembali saat selesai', () => {
    const rule: PriceRule = {
      name: 'Jam tenang',
      type: 'percentage',
      value: 50,
      scope: 'all',
      targetIds: [],
      outletIds: [],
      days: [],
      from: '',
      until: '',
      start: '14:00',
      end: '16:00',
      isActive: true,
    };
    const at = (time: string) =>
      applyPriceRules<Menu>(
        [latte],
        [rule],
        'a',
        new Date(`2027-01-04T${time}:00+07:00`),
      );
    const during = refreshLines([line()], at('14:00'));
    // (10.000 + 4.000) x 2. Harga varian tidak ikut dipotong.
    expect(cartTotals(during, null).total).toBe(28_000);
    expect(cartTotals(refreshLines(during, at('16:00')), null).total).toBe(
      48_000,
    );
  });

  it('bill tersimpan dan menu yang sudah dihapus tetap memakai harga lamanya', () => {
    const saved = [line({ locked: true })];
    expect(refreshLines(saved, [{ ...latte, price: 1 }])).toBe(saved);
    const gone = [line()];
    expect(refreshLines(gone, [])).toBe(gone);
  });
});

describe('voucher di pesanan ojek online', () => {
  it('belanja minimal dihitung dari harga aplikasinya', () => {
    const voucher = {
      code: 'HEMAT',
      type: 'percentage',
      value: 10,
      minSpend: 50_000,
    };
    const lines = [line()];
    const ojek = priceList(
      { gofood: { enabled: true, markup: 20, commission: 20 } } as never,
      'gofood',
    );
    expect(voucherProblem(voucher, lines)).toContain('Belanja minimal');
    const total = cartTotals(lines, null, 0, ojek).subtotal;
    expect(total).toBeGreaterThan(50_000);
    expect(voucherProblem(voucher, lines, Date.now(), ojek)).toBeNull();
    expect(cartTotals(lines, voucherRule(voucher), 0, ojek).discount).toBe(
      Math.round(total / 10),
    );
  });
});
