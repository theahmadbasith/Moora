// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { needsKitchen, nextStage, stageAfterSave } from './kitchen';
import {
  ALL,
  can,
  cleanAccess,
  grantList,
  homePath,
  normalizeRole,
  presetAccess,
  type AccessMap,
} from './roles';
import { outletTables, parseTable, selfOrderUrl, tableLabel } from './tables';
import { jakartaDate } from './dates';
import { resolveMenu, type OutletProduct } from './menu';
import { buildReceiptNumber, stockDeltas } from './order';

describe('roles', () => {
  const kasir = (access: AccessMap, outletId = 'a') => ({
    role: 'kasir' as const,
    outletId,
    access,
  });

  it('maps legacy roles and rejects unknown ones', () => {
    expect(normalizeRole('superadmin')).toBe('owner');
    expect(['kasir', 'outlet', 'user', 'dapur'].map(normalizeRole)).toEqual([
      'kasir',
      'kasir',
      'kasir',
      'dapur',
    ]);
    expect(normalizeRole('root')).toBeNull();
    expect(normalizeRole('constructor')).toBeNull();
    expect(can({ role: null }, 'dashboard', 'view')).toBe(false);
  });
  it('follows the ticked features of the active outlet', () => {
    const access: AccessMap = {
      a: { cashier: 'edit', products: 'view' },
      b: { reports: 'view' },
    };
    expect(can(kasir(access), 'cashier', 'edit')).toBe(true);
    expect(can(kasir(access), 'products', 'edit')).toBe(false);
    expect(can(kasir(access, 'b'), 'cashier', 'view')).toBe(false);
    expect(can(kasir(access, 'b'), 'reports', 'view')).toBe(true);
    expect(can(kasir({}), 'settings', 'view')).toBe(true);
    expect(can(kasir({}), 'settings', 'edit')).toBe(false);
  });
  it('gives admins everything and owners one scope for all outlets', () => {
    expect(can({ role: 'admin' }, 'accounts', 'edit')).toBe(true);
    const owner = {
      role: 'owner' as const,
      access: { [ALL]: presetAccess('owner') },
    };
    expect(can(owner, 'reports', 'view')).toBe(true);
    expect(can(owner, 'cashier', 'view')).toBe(false);
  });
  it('opens the first page the account may see', () => {
    expect(homePath(kasir({ a: presetAccess('kasir') }))).toBe(
      '/admin/cashier',
    );
    expect(
      homePath({
        role: 'dapur',
        outletId: 'a',
        access: { a: presetAccess('dapur') },
      }),
    ).toBe('/admin/kitchen');
    expect(homePath(kasir({}))).toBe('/admin/settings');
  });
  it('stores only features the role may have', () => {
    expect(
      cleanAccess('kasir', ['a'], {
        a: { accounts: 'edit', cashier: 'edit' },
        lain: { cashier: 'edit' },
      }),
    ).toEqual({ a: { cashier: 'edit' } });
    expect(cleanAccess('dapur', ['a'], { a: { cashier: 'edit' } })).toEqual({
      a: { kitchen: 'edit' },
    });
    expect(
      grantList({ a: { cashier: 'edit' }, b: { reports: 'view' } }),
    ).toEqual(['cashier:edit', 'cashier:view', 'reports:view']);
  });
});

describe('kitchen', () => {
  it('walks every stage and stops at the end', () => {
    expect(
      ['pending', 'diproses', 'siap', 'diantarkan', 'aneh'].map(nextStage),
    ).toEqual(['diproses', 'dimasak', 'diantarkan', null, null]);
  });
  it('sends only orders with cooked items', () => {
    const products = [
      { id: 1, categoryId: 'x' },
      { id: 2, categoryId: 'y' },
    ];
    const categories = [{ id: 'x', needsKitchen: false }, { id: 'y' }];
    expect(needsKitchen([{ productId: 1 }], products, categories)).toBe(false);
    expect(
      needsKitchen(
        [{ productId: 1 }, { productId: '2' }],
        products,
        categories,
      ),
    ).toBe(true);
  });
  it('returns a finished order to the kitchen only when its items change', () => {
    expect(stageAfterSave(null, true, true)).toBe('diproses');
    expect(stageAfterSave('siap', true, false)).toBe('siap');
    expect(stageAfterSave('siap', true, true)).toBe('diproses');
    expect(stageAfterSave(undefined, false, true)).toBeNull();
  });
});

describe('tables', () => {
  it('reads old plain names and new area names', () => {
    expect(parseTable('5')).toEqual({ area: 'Lantai 1', name: '5' });
    expect(parseTable('Teras - VIP - 2')).toEqual({
      area: 'Teras',
      name: 'VIP - 2',
    });
    expect(tableLabel('Teras - 3')).toBe('Meja 3');
    expect(outletTables({ tables: [] }, { tables: ['1'] })).toEqual([]);
    expect(outletTables({}, { tables: ['1'] })).toEqual(['1']);
  });
  it('builds a link that names the outlet and the table', () => {
    const url = new URL(selfOrderUrl('pesan.contoh.id', 'a', 'Teras - 3'));
    expect([
      url.origin,
      url.searchParams.get('outlet'),
      url.searchParams.get('table'),
    ]).toEqual(['https://pesan.contoh.id', 'a', 'Teras - 3']);
    expect(
      new URL(
        selfOrderUrl('https://x.id', 'a', 'Bawa Pulang'),
      ).searchParams.has('table'),
    ).toBe(false);
  });
});

describe('jakartaDate', () => {
  it('uses the Jakarta day just after midnight', () => {
    expect(jakartaDate('2026-12-30T17:05:00Z')).toBe('2026-12-31');
    expect(jakartaDate('2026-12-30T16:59:00Z')).toBe('2026-12-30');
  });
});

describe('resolveMenu', () => {
  const products = [
    { id: 1, price: 5000, stock: 99, brandId: 'teh' },
    { id: 2, price: 8000, stock: 99, brandId: 'teh' },
    { id: 3, price: 12000, stock: 99, brandId: 'kopi' },
  ];
  const setting = (o: Partial<OutletProduct>): OutletProduct => ({
    outletId: 'a',
    productId: '1',
    isActive: true,
    price: null,
    stock: 10,
    ...o,
  });

  it('applies outlet price and stock without touching other outlets', () => {
    const settings = [
      setting({ price: 6000 }),
      setting({ outletId: 'b', stock: 3 }),
    ];
    expect(resolveMenu(products, settings, 'a', 'teh')).toEqual([
      { ...products[0], price: 6000, stock: 10 },
    ]);
    expect(resolveMenu(products, settings, 'b', 'teh')[0]).toMatchObject({
      price: 5000,
      stock: 3,
    });
  });
  it('hides inactive products, even when they are the only setting', () => {
    expect(
      resolveMenu(products, [setting({ isActive: false })], 'a', 'teh'),
    ).toEqual([]);
  });
  it('allows a free item at price 0', () => {
    expect(resolveMenu(products, [setting({ price: 0 })], 'a')[0].price).toBe(
      0,
    );
  });
  it('falls back to legacy assignment before an outlet has its own menu', () => {
    const legacy = [
      { id: 1, price: 1, stock: 1, outletIds: ['b'] },
      { id: 2, price: 1, stock: 1 },
    ];
    expect(resolveMenu(legacy, [], 'a').map((p) => p.id)).toEqual([2]);
  });
});

describe('orders', () => {
  it('sums variants of one product and returns only the difference', () => {
    const before = [
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
    ];
    const after = [
      { productId: '1', quantity: 1 },
      { productId: 1, quantity: 3 },
    ];
    expect([...stockDeltas(before, after)]).toEqual([
      ['1', -2],
      ['2', 1],
    ]);
    expect(stockDeltas(after, after).size).toBe(0);
  });
  it('ignores products without stock tracking', () => {
    expect(
      stockDeltas([], [{ productId: 1, quantity: 1, trackStock: false }]).size,
    ).toBe(0);
  });
  it('builds receipt numbers unique per outlet and device', () => {
    const at = new Date('2026-12-30T17:05:00Z');
    expect(
      buildReceiptNumber({
        outletCode: 'tw-1',
        deviceCode: 'a7f3',
        sequence: 42,
        at,
      }),
    ).toBe('TW1-261231-A7F3-0042');
  });
});
