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
  documentId,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountDoc } from './seed';

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as any;
const stats = (uid: string) => collection(as(uid), 'daily_stats');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moora-target',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as any;
    await setDoc(doc(db, 'accounts/admin'), accountDoc('admin'));
    await setDoc(doc(db, 'accounts/owner'), accountDoc('owner'));
    // Kasir bawaan tidak membuka beranda; kepala toko diberi haknya di outlet a.
    await setDoc(doc(db, 'accounts/kasir'), accountDoc('kasir', ['a']));
    await setDoc(
      doc(db, 'accounts/kepala'),
      accountDoc('kasir', ['a'], { a: { dashboard: 'view' } }),
    );
    for (const outlet of ['a', 'b']) {
      await setDoc(doc(db, `outlets/${outlet}`), { name: outlet });
      await setDoc(doc(db, `daily_stats/${outlet}_2026-05-01`), {
        outlet_id: outlet,
        date: '2026-05-01',
        total: 100_000,
        count: 4,
      });
      await setDoc(doc(db, `sales_archive/${outlet}_2026-05-01`), {
        outlet_id: outlet,
        date: '2026-05-01',
      });
    }
  });
});

describe('ringkasan harian untuk target', () => {
  const month = [
    where('date', '>=', '2026-05-01'),
    where('date', '<=', '2026-05-31'),
  ];
  it('admin dan owner membaca sebulan untuk semua outlet', async () => {
    await assertSucceeds(getDocs(query(stats('admin'), ...month)));
    await assertSucceeds(getDocs(query(stats('owner'), ...month)));
  });
  it('akun outlet hanya membaca outletnya sendiri', async () => {
    const at = (uid: string, outlet: string) =>
      getDocs(query(stats(uid), where('outlet_id', '==', outlet)));
    await assertSucceeds(at('kepala', 'a'));
    await assertFails(at('kepala', 'b'));
    await assertFails(getDocs(query(stats('kepala'), ...month)));
    await assertFails(at('kasir', 'a'));
  });
  it('riwayat harian tidak bisa dihapus siapa pun', async () => {
    await assertFails(deleteDoc(doc(as('admin'), 'daily_stats/a_2026-05-01')));
  });
});

describe('arsip penjualan lama', () => {
  const month = (uid: string, outlet: string) =>
    query(
      collection(as(uid), 'sales_archive'),
      where('outlet_id', '==', outlet),
      where(documentId(), '>=', `${outlet}_2026-05-01`),
      where(documentId(), '<=', `${outlet}_2026-05-31`),
    );
  it('dibaca admin dan anggota outletnya saja', async () => {
    const mine = await assertSucceeds(getDocs(month('admin', 'a')));
    expect(mine.size).toBe(1);
    await assertSucceeds(getDocs(month('kepala', 'a')));
    await assertFails(getDocs(month('kepala', 'b')));
  });
  it('tidak bisa diubah dari aplikasi, termasuk oleh admin', async () => {
    const entry = doc(as('admin'), 'sales_archive/a_2026-05-01');
    await assertFails(updateDoc(entry, { date: '2026-05-02' }));
    await assertFails(deleteDoc(entry));
  });
});

describe('target outlet', () => {
  it('hanya admin yang mengubahnya', async () => {
    const target = { sales_target: 5_000_000 };
    await assertSucceeds(updateDoc(doc(as('admin'), 'outlets/a'), target));
    await assertFails(updateDoc(doc(as('owner'), 'outlets/a'), target));
    await assertFails(updateDoc(doc(as('kepala'), 'outlets/a'), target));
  });
});
