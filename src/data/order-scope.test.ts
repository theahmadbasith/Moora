import { describe, expect, it } from 'vitest';
import { covers, inScope, type OrderScope } from './order-scope';
import type { OrderDoc } from './orders';

const scope = (part: Partial<OrderScope> = {}): OrderScope => ({
  outletId: null,
  since: '2027-01-02T00:00:00.000Z',
  closedToo: false,
  ...part,
});
const order = (part: Partial<OrderDoc>): OrderDoc =>
  ({
    id: 'a',
    outlet_id: 'o1',
    status: 'lunas',
    date: '2027-01-02T05:00:00.000Z',
    ...part,
  }) as OrderDoc;

describe('memakai langganan yang sudah terbuka', () => {
  it('semua outlet mencakup satu outlet, tidak sebaliknya', () => {
    expect(covers(scope(), scope({ outletId: 'o1' }))).toBe(true);
    expect(covers(scope({ outletId: 'o1' }), scope())).toBe(false);
    expect(covers(scope({ outletId: 'o1' }), scope({ outletId: 'o2' }))).toBe(
      false,
    );
  });
  it('rentang lebih panjang mencakup yang lebih pendek', () => {
    const month = scope({ since: '2026-12-01T00:00:00.000Z' });
    expect(covers(month, scope())).toBe(true);
    expect(covers(scope(), month)).toBe(false);
  });
  it('hitungan shift butuh bill lama yang baru dilunasi', () => {
    expect(covers(scope(), scope({ closedToo: true }))).toBe(false);
    expect(covers(scope({ closedToo: true }), scope())).toBe(true);
  });
});

describe('menyaring hasilnya', () => {
  it('membuang outlet lain dan pesanan sebelum batas', () => {
    const wanted = scope({ outletId: 'o1' });
    expect(inScope(order({}), wanted)).toBe(true);
    expect(inScope(order({ outlet_id: 'o2' }), wanted)).toBe(false);
    expect(inScope(order({ date: '2027-01-01T05:00:00.000Z' }), wanted)).toBe(
      false,
    );
  });
  it('bill lama yang belum lunas tetap ikut', () => {
    const old = order({
      date: '2026-12-20T05:00:00.000Z',
      status: 'belum lunas',
    });
    expect(inScope(old, scope())).toBe(true);
  });
  it('bill lama yang dilunasi hari ini hanya ikut bila diminta', () => {
    const old = order({
      date: '2026-12-20T05:00:00.000Z',
      closed_at: '2027-01-02T06:00:00.000Z',
    });
    expect(inScope(old, scope())).toBe(false);
    expect(inScope(old, scope({ closedToo: true }))).toBe(true);
  });
});
