import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { accountDoc } from './seed';

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as any;
const move = (outlet: string, extra: Record<string, unknown> = {}) => ({
  ingredient_id: 'susu',
  outlet_id: outlet,
  kind: 'masuk',
  quantity: 1000,
  date: '2026-05-01T00:00:00.000Z',
  ...extra,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moora-bahan',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as any;
    await setDoc(doc(db, 'accounts/admin'), accountDoc('admin'));
    // Kasir bawaan tidak mengurus stok; kasir gudang diberi haknya di outlet a saja.
    await setDoc(doc(db, 'accounts/kasir'), accountDoc('kasir', ['a']));
    await setDoc(
      doc(db, 'accounts/gudang'),
      accountDoc('kasir', ['a'], {
        a: {
          stockIn: 'edit',
          stockOut: 'edit',
          stockOpname: 'edit',
          suppliers: 'edit',
        },
      }),
    );
    await setDoc(doc(db, 'ingredients/susu'), { name: 'Susu', unit: 'ml' });
    await setDoc(doc(db, 'recipes/latte'), { items: [] });
    await setDoc(doc(db, 'ingredient_moves/a'), move('a'));
    await setDoc(doc(db, 'ingredient_moves/b'), move('b'));
  });
});

describe('bahan dan resep', () => {
  it('bahan diubah pemegang hak stok, resep diubah pemegang hak produk', async () => {
    const change = { name: 'Susu segar' };
    await assertSucceeds(
      updateDoc(doc(as('gudang'), 'ingredients/susu'), change),
    );
    await assertFails(updateDoc(doc(as('kasir'), 'ingredients/susu'), change));
    await assertFails(
      setDoc(doc(as('gudang'), 'recipes/latte'), { items: [1] }),
    );
    await assertSucceeds(
      setDoc(doc(as('admin'), 'recipes/latte'), { items: [1] }),
    );
  });
  it('orang luar tidak bisa melihat resep', async () => {
    const guest = env.unauthenticatedContext().firestore() as any;
    await assertFails(getDoc(doc(guest, 'recipes/latte')));
    await assertFails(getDoc(doc(guest, 'ingredients/susu')));
  });
});

describe('catatan bahan', () => {
  it('hanya dibuat dan dihapus di outlet sendiri', async () => {
    const db = as('gudang');
    await assertSucceeds(setDoc(doc(db, 'ingredient_moves/1'), move('a')));
    await assertFails(setDoc(doc(db, 'ingredient_moves/2'), move('b')));
    await assertFails(deleteDoc(doc(db, 'ingredient_moves/b')));
    await assertSucceeds(deleteDoc(doc(db, 'ingredient_moves/a')));
    await assertFails(
      setDoc(doc(as('kasir'), 'ingredient_moves/3'), move('a')),
    );
  });
  it('dibaca per outlet', async () => {
    const list = (outlet: string) =>
      getDocs(
        query(
          collection(as('gudang'), 'ingredient_moves'),
          where('outlet_id', '==', outlet),
        ),
      );
    await assertSucceeds(list('a'));
    await assertFails(list('b'));
  });
  it('jenis asing, jumlah minus, dan perubahan isi ditolak', async () => {
    const db = as('admin');
    await assertFails(
      setDoc(doc(db, 'ingredient_moves/4'), move('a', { kind: 'lain' })),
    );
    await assertFails(
      setDoc(doc(db, 'ingredient_moves/5'), move('a', { quantity: -5 })),
    );
    await assertFails(
      updateDoc(doc(db, 'ingredient_moves/a'), { quantity: 1 }),
    );
  });
});
