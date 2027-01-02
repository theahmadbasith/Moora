import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountDoc } from './seed';
import {
  buildOrderBatch,
  saveOrder,
  StockError,
  voidOrder,
  type OrderDoc,
} from '@/data/orders';

let env: RulesTestEnvironment;
const as = (role: string, outletId?: string) =>
  env
    .authenticatedContext(`${role}-${outletId ?? 'all'}`)
    .firestore() as unknown as Firestore;
const anon = () =>
  env.unauthenticatedContext().firestore() as unknown as Firestore;
const unexpected = (_: OrderDoc, e: unknown) => {
  throw e;
};

const order = (id: string, qty = 1, extra: Record<string, unknown> = {}) => ({
  id,
  outlet_id: 'a',
  status: 'lunas' as const,
  business_date: '2026-12-30',
  total: 5000 * qty,
  profit: 2000 * qty,
  items: [
    {
      product_id: 'teh',
      product_name: 'Teh',
      quantity: qty,
      price: 5000,
      hpp: 3000,
      subtotal: 5000 * qty,
      discount_type: null,
      discount_value: 0,
      discount_amount: 0,
      selected_variants: [],
      notes: null,
      track_stock: true,
    },
  ],
  ...extra,
});
const save = (
  db: Firestore,
  o: ReturnType<typeof order>,
  previous?: OrderDoc,
) => saveOrder(db, { order: o, previous, usesOutletStock: true }, unexpected);

const read = async (path: string) => {
  let data: any;
  await env.withSecurityRulesDisabled(async (c) => {
    data = (await getDoc(doc(c.firestore() as any, path))).data();
  });
  return data;
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moora',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8188,
    },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as any;
    await setDoc(doc(db, 'outlet_products/a_teh'), {
      outlet_id: 'a',
      product_id: 'teh',
      stock: 100,
      price: null,
      is_active: true,
    });
    await setDoc(doc(db, 'outlet_products/b_teh'), {
      outlet_id: 'b',
      product_id: 'teh',
      stock: 100,
      price: null,
      is_active: true,
    });
    for (const [role, outlet] of [
      ['owner'],
      ['admin'],
      ['kasir', 'a'],
      ['kasir', 'b'],
      ['dapur', 'a'],
    ] as const) {
      await setDoc(
        doc(db, `accounts/${role}-${outlet ?? 'all'}`),
        accountDoc(role, outlet ? [outlet] : []),
      );
    }
    await setDoc(doc(db, 'users/u1'), {
      username: 'x',
      password_hash: 'secret',
    });
  });
});

describe('orders', () => {
  it('keeps stock and totals exact when 40 orders arrive together', async () => {
    const [one, two] = [as('kasir', 'a'), as('admin')];
    await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        save(i % 2 ? one : two, order(`o${i}`, 2)),
      ),
    );
    expect((await read('outlet_products/a_teh')).stock).toBe(20);
    expect((await read('outlet_products/b_teh')).stock).toBe(100);
    expect(await read('daily_stats/a_2026-12-30')).toMatchObject({
      total: 400000,
      profit: 160000,
      count: 40,
      void_count: 0,
    });
  });

  const guarded = (
    db: Firestore,
    o: ReturnType<typeof order>,
    previous?: OrderDoc,
  ) =>
    saveOrder(
      db,
      { order: o, previous, usesOutletStock: true, guardStock: true },
      unexpected,
    );

  it('sells the last items exactly once when many tills want them together', async () => {
    await env.withSecurityRulesDisabled((c) =>
      updateDoc(doc(c.firestore() as any, 'outlet_products/a_teh'), {
        stock: 5,
      }),
    );
    const tills = [as('kasir', 'a'), as('admin')];
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        guarded(tills[i % 2], order(`last${i}`)),
      ),
    );
    const sold = results.filter((r) => r.status === 'fulfilled').length;
    expect(sold).toBe(5);
    for (const r of results)
      if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(StockError);
    expect((await read('outlet_products/a_teh')).stock).toBe(0);
    expect(await read('daily_stats/a_2026-12-30')).toMatchObject({
      count: 5,
      total: 25000,
    });
  });

  it('checks only the added items of an open bill, and still pays it at zero stock', async () => {
    const db = as('kasir', 'a');
    const open = await guarded(
      db,
      order('full', 100, { status: 'belum lunas' }) as any,
    );
    await expect(
      guarded(
        db,
        order('full', 101, { status: 'belum lunas' }) as any,
        open.order,
      ),
    ).rejects.toThrow('tinggal 0');
    await guarded(db, order('full', 100), open.order);
    expect((await read('outlet_products/a_teh')).stock).toBe(0);
  });

  it('records money already received even when the stock has run out', async () => {
    const db = as('kasir', 'a');
    await save(db, order('first', 100));
    await save(db, order('paid-by-qris', 1));
    expect((await read('outlet_products/a_teh')).stock).toBe(-1);
    expect((await read('daily_stats/a_2026-12-30')).count).toBe(2);
  });

  it('lets a till read voids of its own outlet for the drawer count', async () => {
    const voids = (outlet: string) =>
      getDocs(
        query(
          collection(as('kasir', 'a'), 'transactions'),
          where('outlet_id', '==', outlet),
          where('voided_at', '>=', '2026-12-30'),
        ),
      );
    await assertSucceeds(voids('a'));
    await assertFails(voids('b'));
  });

  it('rejects a replay as a whole, so stock is taken once', async () => {
    const db = as('kasir', 'a');
    await save(db, order('same', 3));
    await assertFails(
      buildOrderBatch(db, {
        order: order('same', 3),
        usesOutletStock: true,
      }).batch.commit(),
    );
    expect((await read('outlet_products/a_teh')).stock).toBe(97);
    expect((await read('daily_stats/a_2026-12-30')).count).toBe(1);
  });

  it('applies only the difference when an open bill is edited, then paid', async () => {
    const db = as('kasir', 'a');
    const open = await save(
      db,
      order('bill', 5, { status: 'belum lunas' }) as any,
    );
    expect(await read('daily_stats/a_2026-12-30')).toBeUndefined();
    const edited = await save(
      db,
      order('bill', 2, { status: 'belum lunas' }) as any,
      open.order,
    );
    await save(db, order('bill', 2), edited.order);
    expect((await read('outlet_products/a_teh')).stock).toBe(98);
    expect(await read('daily_stats/a_2026-12-30')).toMatchObject({
      total: 10000,
      count: 1,
    });
  });

  it('returns stock and money when a paid order is voided, once', async () => {
    const db = as('admin');
    const saved = await save(db, order('v', 4));
    const meta = {
      reason: 'Salah input',
      by: 'Kasir A',
      usesOutletStock: true,
    };
    const voided = await voidOrder(db, saved.order, meta, unexpected);
    expect((await read('outlet_products/a_teh')).stock).toBe(100);
    expect(await read('daily_stats/a_2026-12-30')).toMatchObject({
      total: 0,
      profit: 0,
      count: 0,
      void_count: 1,
    });
    await assertFails(voidOrder(db, voided.order, meta, unexpected));
    expect(() =>
      voidOrder(db, saved.order, { ...meta, reason: ' ' }, unexpected),
    ).toThrow('Alasan');
  });

  it('refuses the slower of two edits instead of overwriting the first', async () => {
    const db = as('kasir', 'a');
    const open = await save(
      db,
      order('x', 1, { status: 'belum lunas' }) as any,
    );
    await save(db, order('x', 2), open.order);
    await assertFails(save(db, order('x', 9), open.order));
    expect((await read('outlet_products/a_teh')).stock).toBe(98);
  });
});

describe('access', () => {
  it('locks an outlet to itself', async () => {
    const [a, b] = [as('kasir', 'a'), as('kasir', 'b')];
    await save(a, order('mine'));
    await assertFails(save(b, order('theirs')));
    await assertFails(getDocs(collection(b, 'transactions')));
    await assertFails(
      getDocs(
        query(collection(b, 'transactions'), where('outlet_id', '==', 'a')),
      ),
    );
    await assertSucceeds(
      getDocs(
        query(collection(a, 'transactions'), where('outlet_id', '==', 'a')),
      ),
    );
    await assertFails(updateDoc(doc(b, 'outlet_products/a_teh'), { stock: 0 }));
    await assertFails(updateDoc(doc(a, 'outlet_products/a_teh'), { price: 1 }));
    await assertFails(getDocs(collection(a, 'expenses')));
  });
  it('lets the owner read everything but never sell', async () => {
    await save(as('kasir', 'a'), order('s'));
    await assertSucceeds(getDocs(collection(as('owner'), 'transactions')));
    await assertFails(save(as('owner'), order('nope')));
  });
  it('hides accounts from every client', async () => {
    for (const db of [anon(), as('kasir', 'a'), as('admin'), as('owner')])
      await assertFails(getDoc(doc(db, 'users/u1')));
  });
  it('gives visitors without an account nothing but the store look', async () => {
    const guest = anon();
    await assertSucceeds(getDocs(collection(guest, 'store_settings')));
    for (const name of [
      'products',
      'outlet_products',
      'vouchers',
      'outlets',
      'transactions',
    ]) {
      await assertFails(getDocs(collection(guest, name)));
    }
    await assertFails(
      setDoc(doc(guest, 'transactions/w1'), {
        outlet_id: 'a',
        status: 'belum lunas',
        remarks: 'Pesanan Web',
        revision: 1,
      }),
    );
    await assertFails(
      setDoc(doc(guest, 'transaction_items/i1'), { transaction_id: 'w1' }),
    );
  });
});

describe('features per account', () => {
  const grant = (access: Record<string, any>, outlets = ['a']) =>
    env.withSecurityRulesDisabled((c) =>
      setDoc(
        doc(c.firestore() as any, 'accounts/kasir-a'),
        accountDoc('kasir', outlets, access),
      ),
    );

  it('lets a cashier void paid orders only when the admin allows it', async () => {
    const db = as('kasir', 'a');
    const saved = await save(db, order('v2'));
    const meta = { reason: 'Salah', by: 'K', usesOutletStock: true };
    await assertFails(voidOrder(db, saved.order, meta, unexpected));
    await grant({ a: { cashier: 'edit', history: 'edit' } });
    await assertSucceeds(voidOrder(db, saved.order, meta, unexpected));
  });
  it('closes the cashier when the feature is not ticked', async () => {
    await grant({ a: { history: 'view' } });
    await assertFails(save(as('kasir', 'a'), order('no')));
  });
  it('applies to the ticked outlet only', async () => {
    await grant({ a: { cashier: 'edit' }, b: { history: 'view' } }, ['a', 'b']);
    const db = as('kasir', 'a');
    await assertSucceeds(save(db, order('ok')));
    await assertFails(
      saveOrder(
        db,
        { order: { ...order('no'), outlet_id: 'b' }, usesOutletStock: true },
        unexpected,
      ),
    );
    await assertSucceeds(
      getDocs(
        query(collection(db, 'transactions'), where('outlet_id', '==', 'b')),
      ),
    );
  });
  it('lets self order staff change its settings but not switch features on', async () => {
    await env.withSecurityRulesDisabled((c) =>
      setDoc(doc(c.firestore() as any, 'outlets/a'), {
        name: 'A',
        kitchen_enabled: false,
        self_order_enabled: true,
      }),
    );
    await assertFails(
      updateDoc(doc(as('kasir', 'a'), 'outlets/a'), {
        tables: ['Lantai 1 - 1'],
      }),
    );
    await grant({ a: { selfOrder: 'edit' } });
    const db = as('kasir', 'a');
    await assertSucceeds(
      updateDoc(doc(db, 'outlets/a'), { tables: ['Lantai 1 - 1'] }),
    );
    await assertFails(
      updateDoc(doc(db, 'outlets/a'), { kitchen_enabled: true }),
    );
    await assertSucceeds(
      setDoc(doc(db, 'banners/1'), { outlet_id: 'a', title: 'x' }),
    );
    await assertFails(
      setDoc(doc(db, 'banners/2'), { outlet_id: 'b', title: 'x' }),
    );
    await assertFails(
      setDoc(doc(db, 'banners/3'), { outlet_id: null, title: 'x' }),
    );
  });
});

describe('shift and cash drawer', () => {
  it('only adds to the drawer record, and closes once', async () => {
    const db = as('kasir', 'a');
    const shift = doc(db, 'shifts/s');
    const out = {
      id: '1',
      type: 'out',
      amount: 20000,
      note: 'es batu',
      at: 'x',
      by: 'kasir',
    };
    await assertSucceeds(
      setDoc(shift, {
        outlet_id: 'a',
        status: 'open',
        opening_cash: 200000,
        opened_at: 'x',
        opened_by: 'kasir',
        cash_moves: [],
      }),
    );
    await assertSucceeds(updateDoc(shift, { cash_moves: arrayUnion(out) }));
    await assertFails(updateDoc(shift, { cash_moves: [] }));
    await assertFails(
      updateDoc(shift, { cash_moves: [{ ...out, amount: 1 }] }),
    );
    await assertFails(updateDoc(shift, { opening_cash: 0 }));
    await assertFails(
      updateDoc(doc(as('kasir', 'b'), 'shifts/s'), { status: 'closed' }),
    );
    await assertSucceeds(
      updateDoc(shift, {
        status: 'closed',
        expected_cash: 180000,
        counted_cash: 179000,
      }),
    );
    await assertFails(updateDoc(shift, { counted_cash: 180000 }));
  });
});

describe('kitchen', () => {
  const stage = (o: OrderDoc, status: string) => ({
    kitchen_status: status,
    kitchen_at: 'x',
    updated_at: 'x',
    revision: (o.revision ?? 0) + 1,
  });
  it('moves the stage of its own outlet and nothing else', async () => {
    const saved = await save(
      as('kasir', 'a'),
      order('k', 1, { kitchen_status: 'diproses' }),
    );
    const cook = as('dapur', 'a');
    await assertSucceeds(
      getDocs(
        query(collection(cook, 'transactions'), where('outlet_id', '==', 'a')),
      ),
    );
    await assertSucceeds(
      updateDoc(doc(cook, 'transactions/k'), stage(saved.order, 'dimasak')),
    );
    await assertFails(
      updateDoc(doc(cook, 'transactions/k'), {
        ...stage({ ...saved.order, revision: 2 }, 'siap'),
        total: 1,
      }),
    );
    await assertFails(save(cook, order('jual')));
    await save(as('kasir', 'b'), { ...order('kb'), outlet_id: 'b' });
    await assertFails(
      updateDoc(doc(cook, 'transactions/kb'), {
        kitchen_status: 'siap',
        revision: 2,
      }),
    );
  });
  it('keeps the public status of a self order in step, without the order itself', async () => {
    await save(
      as('admin'),
      order('web', 1, { source: 'self_order', kitchen_status: 'diproses' }),
    );
    const guest = anon();
    expect(
      (await getDoc(doc(guest, 'self_order_status/web'))).data(),
    ).toMatchObject({
      outlet_id: 'a',
      status: 'lunas',
      kitchen_status: 'diproses',
    });
    await assertFails(getDocs(collection(guest, 'self_order_status')));
    await assertFails(getDoc(doc(guest, 'transactions/web')));
    await assertFails(
      setDoc(doc(guest, 'self_order_status/web'), { status: 'batal' }),
    );
  });
});
