import { describe, expect, it } from 'vitest';
import {
  applyPriceRules,
  priceRuleProblem,
  rulePrice,
  ruleRuns,
  type PriceRule,
} from './price-rule';

const rule = (part: Partial<PriceRule> = {}): PriceRule => ({
  name: 'Jam tenang',
  type: 'percentage',
  value: 20,
  scope: 'all',
  targetIds: [],
  outletIds: [],
  days: [],
  from: '',
  until: '',
  start: '',
  end: '',
  isActive: true,
  ...part,
});
const wib = (text: string) => new Date(`${text}:00+07:00`);

describe('waktu berlaku', () => {
  it('memakai jam WIB, termasuk menit pertama dan tanpa menit terakhir', () => {
    const r = rule({ start: '14:00', end: '16:00' });
    expect(ruleRuns(r, wib('2027-01-04T13:59'))).toBe(false);
    expect(ruleRuns(r, wib('2027-01-04T14:00'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-04T15:59'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-04T16:00'))).toBe(false);
  });
  it('lewat tengah malam mengikuti hari mulainya', () => {
    // 2027-01-02 adalah Sabtu.
    const r = rule({ start: '22:00', end: '02:00', days: [6] });
    expect(ruleRuns(r, wib('2027-01-02T23:00'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-03T01:30'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-03T23:00'))).toBe(false);
    expect(ruleRuns(r, wib('2027-01-02T01:30'))).toBe(false);
  });
  it('menghormati batas tanggal dan sakelar', () => {
    const r = rule({ from: '2027-01-05', until: '2027-01-06' });
    expect(ruleRuns(r, wib('2027-01-04T23:59'))).toBe(false);
    expect(ruleRuns(r, wib('2027-01-05T00:00'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-06T23:59'))).toBe(true);
    expect(ruleRuns(r, wib('2027-01-07T00:00'))).toBe(false);
    expect(ruleRuns(rule({ isActive: false }), new Date())).toBe(false);
  });
});

describe('harga', () => {
  it('membulatkan ke rupiah dan tidak pernah minus', () => {
    expect(rulePrice(3_333, rule({ value: 10 }))).toBe(3_000);
    expect(rulePrice(5_000, rule({ type: 'nominal', value: 9_000 }))).toBe(0);
    expect(rulePrice(5_000, rule({ type: 'price', value: 4_000 }))).toBe(4_000);
  });
  it('memilih yang termurah tanpa menumpuk, dan menyimpan harga normal', () => {
    const menu = [
      { id: 'teh', price: 10_000, categoryId: 'minum' },
      { id: 'roti', price: 8_000, categoryId: 'makan' },
    ];
    const out = applyPriceRules(
      menu,
      [
        rule({ scope: 'category', targetIds: ['minum'] }),
        rule({
          name: 'Teh hemat',
          type: 'nominal',
          value: 3_000,
          scope: 'product',
          targetIds: ['teh'],
        }),
        rule({ outletIds: ['lain'], value: 90 }),
      ],
      'pusat',
      wib('2027-01-04T10:00'),
    );
    expect(out[0]).toEqual({
      ...menu[0],
      price: 7_000,
      normalPrice: 10_000,
      priceRule: 'Teh hemat',
    });
    expect(out[1]).toBe(menu[1]);
  });
});

it('menolak aturan yang tidak lengkap', () => {
  expect(priceRuleProblem(rule())).toBeNull();
  expect(priceRuleProblem(rule({ value: 0 }))).toMatch(/nilai/);
  expect(priceRuleProblem(rule({ scope: 'product' }))).toMatch(/produk/);
  expect(priceRuleProblem(rule({ type: 'price' }))).toMatch(/khusus/);
  expect(priceRuleProblem(rule({ start: '10:00' }))).toMatch(/jam/);
});
