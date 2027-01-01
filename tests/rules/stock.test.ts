import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const current = vi.hoisted(() => ({ db: null as any }));
vi.mock('@/lib/firebase', () => ({
  get db() {
    return current.db;
  },
}));
vi.mock('@/data/outlet-menu', () => ({ useAllOutletProducts: () => [] }));
vi.mock('@/hooks/db-hooks', () => ({
  useDbQuery: () => [],
  toDb: (o: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [
        k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`),
        v,
      ]),
    ),
}));
import { accountDoc } from './seed';
import {
  finishOpname,
  recordStock,
  removeStock,
  saveCount,
  sellAtOutlets,
  startOpname,
} from '@/data/stock';

let env: RulesTestEnvironment;
const as = (role: string) => env.authenticatedContext(role).firestore() as any;
const read = async (path: string) => {
  let data: any;
  await env.withSecurityRulesDisabled(async (c) => {
    data = (await getDoc(doc(c.firestore() as any, path))).data();
  });
  return data;
};
const only = async (name: string) => {
  let rows: any[] = [];
  await env.withSecurityRulesDisabled(async (c) => {
    rows = (await getDocs(collection(c.firestore() as any, name))).docs.map(
      (d) => ({ id: d.id, ...d.data() }),
    );
  });
  return rows;
};

beforeAll(async () => {
  vi.stubGlobal('navigator', { onLine: true });
  env = await initializeTestEnvironment({
    projectId: 'demo-moora-stock',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as any;
    for (const role of ['owner', 'admin', 'kasir'] as const) {
      await setDoc(
        doc(db, `accounts/${role}`),
        accountDoc(role, role === 'kasir' ? ['a'] : []),
      );
    }
    await setDoc(doc(db, 'products/1'), { name: 'Teh', stock: 99, hpp: 1000 });
    await setDoc(doc(db, 'outlet_products/a_1'), {
      outlet_id: 'a',
      product_id: '1',
      stock: 5,
      is_active: true,
    });
    await setDoc(doc(db, 'outlet_products/b_1'), {
      outlet_id: 'b',
      product_id: '1',
      stock: 5,
      is_active: true,
    });
  });
  current.db = as('admin');
});

const incoming = {
  productId: '1',
  outletId: 'a',
  stockPlace: 'outlet' as const,
  quantity: 10,
  buyPrice: 2000,
  totalPrice: 20000,
};

describe('stock movements', () => {
  it('changes only the chosen outlet, and undo restores it', async () => {
    await recordStock('in', [{ ...incoming, hpp: { old: 1000, next: 1500 } }]);
    expect((await read('outlet_products/a_1')).stock).toBe(15);
    expect((await read('outlet_products/b_1')).stock).toBe(5);
    expect(await read('products/1')).toMatchObject({ stock: 99, hpp: 1500 });
    const [row] = await only('stock_ins');
    await removeStock('in', { id: row.id, ...incoming });
    expect((await read('outlet_products/a_1')).stock).toBe(5);
    expect(await only('stock_ins')).toHaveLength(0);
  });
  it('reverses old records on the catalog, where they were applied', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore() as any, 'stock_outs/7'), {
        product_id: 1,
        quantity: 4,
      });
    });
    await removeStock('out', {
      id: '7',
      productId: 1,
      outletId: 'a',
      quantity: 4,
    });
    expect((await read('products/1')).stock).toBe(103);
    expect((await read('outlet_products/a_1')).stock).toBe(5);
  });
  it('writes nothing when the outlet does not carry the product', async () => {
    await expect(
      recordStock('out', [{ ...incoming, outletId: 'c' }]),
    ).rejects.toThrow();
    expect(await only('stock_outs')).toHaveLength(0);
  });
  it('keeps every movement when many arrive at once', async () => {
    await Promise.all(
      Array.from({ length: 20 }, () =>
        recordStock('out', [{ ...incoming, quantity: 1 }]),
      ),
    );
    expect((await read('outlet_products/a_1')).stock).toBe(-15);
  });
  it('lets only permitted accounts move stock or add a product to outlets', async () => {
    current.db = as('kasir');
    await assertFails(recordStock('in', [incoming]));
    await assertFails(sellAtOutlets('2', ['a'], 5));
    current.db = as('owner');
    await assertFails(recordStock('in', [incoming]));
    await env.withSecurityRulesDisabled((c) =>
      setDoc(
        doc(c.firestore() as any, 'accounts/kasir'),
        accountDoc('kasir', ['a'], { a: { stockIn: 'edit' } }),
      ),
    );
    current.db = as('kasir');
    await assertSucceeds(recordStock('in', [incoming]));
    await assertFails(recordStock('in', [{ ...incoming, outletId: 'b' }]));
  });
});

describe('stock count', () => {
  const line = {
    productId: '1',
    productName: 'Teh',
    unit: 'pcs',
    hpp: 1000,
    system: 5,
    counted: 3,
  };
  const grant = (access: Record<string, string>) =>
    env.withSecurityRulesDisabled((c) =>
      setDoc(
        doc(c.firestore() as any, 'accounts/kasir'),
        accountDoc('kasir', ['a'], { a: access as any }),
      ),
    );

  it('corrects by the gap, so sales after counting are kept', async () => {
    const id = await startOpname({ id: 'a', name: 'A' }, 'Admin');
    await saveCount(id, '1', {
      productId: '1',
      counted: 3,
      system: 5,
      at: '',
      by: 'Admin',
    });
    await recordStock('out', [{ ...incoming, quantity: 1 }]);
    await finishOpname({ id, outletId: 'a' }, [line], 'outlet', 'Admin', '');
    expect((await read('outlet_products/a_1')).stock).toBe(2);
    expect((await read('outlet_products/b_1')).stock).toBe(5);
    expect(await read(`stock_opnames/${id}`)).toMatchObject({
      status: 'final',
      counts: { 1: { counted: 3 } },
    });
  });
  it('is never applied twice', async () => {
    const id = await startOpname({ id: 'a', name: 'A' }, 'Admin');
    await finishOpname({ id, outletId: 'a' }, [line], 'outlet', 'Admin', '');
    await assertFails(
      finishOpname({ id, outletId: 'a' }, [line], 'outlet', 'Admin', ''),
    );
    expect((await read('outlet_products/a_1')).stock).toBe(3);
  });
  it('needs permission at that outlet', async () => {
    current.db = as('kasir');
    await assertFails(startOpname({ id: 'a', name: 'A' }, 'K'));
    await grant({ stockIn: 'edit', stockOpname: 'edit' });
    const id = await startOpname({ id: 'a', name: 'A' }, 'K');
    await assertSucceeds(
      finishOpname({ id, outletId: 'a' }, [line], 'outlet', 'K', ''),
    );
    await assertFails(startOpname({ id: 'b', name: 'B' }, 'K'));
  });
});
