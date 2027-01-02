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
  deleteDoc,
  doc,
  getDoc,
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
const note = (outlet: string) => ({
  outlet_id: outlet,
  number: 'PT/1',
  customer: 'Bu Tini',
  total: 50_000,
  lines: [],
  payments: [],
  is_void: false,
});
const present = (outlet: string, person = 'ani') => ({
  employee_id: person,
  outlet_id: outlet,
  date: '2027-01-02',
  status: 'hadir',
  in_at: '2027-01-02T01:00:00Z',
  out_at: null,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moora-kantor',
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
    await setDoc(doc(db, 'accounts/kasir'), accountDoc('kasir', ['a']));
    await setDoc(
      doc(db, 'accounts/penagih'),
      accountDoc('kasir', ['a'], {
        a: { receivables: 'edit', stockIn: 'edit', expenses: 'edit' },
      }),
    );
    for (const outlet of ['a', 'b'])
      await setDoc(doc(db, `receivables/${outlet}`), note(outlet));
    await setDoc(doc(db, 'employees/ani'), { name: 'Ani', outlet_id: 'a' });
    await setDoc(doc(db, 'employee_pay/ani'), { amount: 75_000 });
  });
});

describe('piutang', () => {
  it('akun outlet hanya membaca dan mencatat di outletnya', async () => {
    const at = (uid: string, outlet: string) =>
      getDocs(
        query(
          collection(as(uid), 'receivables'),
          where('outlet_id', '==', outlet),
        ),
      );
    await assertSucceeds(at('penagih', 'a'));
    await assertFails(at('penagih', 'b'));
    await assertFails(at('kasir', 'a'));
    await assertSucceeds(
      setDoc(doc(as('penagih'), 'receivables/c'), note('a')),
    );
    await assertFails(setDoc(doc(as('penagih'), 'receivables/d'), note('b')));
  });
  it('pembayaran bisa ditambah, tetapi tidak dihapus atau diubah', async () => {
    const ref = doc(as('penagih'), 'receivables/a');
    const payment = { id: 'p1', amount: 20_000 };
    await assertSucceeds(updateDoc(ref, { payments: arrayUnion(payment) }));
    await assertFails(updateDoc(ref, { payments: [] }));
    await assertFails(
      updateDoc(ref, { payments: [{ ...payment, amount: 1 }] }),
    );
    await assertFails(updateDoc(ref, { total: 1 }));
    await assertFails(updateDoc(ref, { is_void: true }));
    await assertSucceeds(
      updateDoc(doc(as('admin'), 'receivables/a'), { is_void: true }),
    );
  });
});

describe('karyawan dan absensi', () => {
  it('kasir melihat nama karyawan, tetapi tidak gajinya', async () => {
    await assertSucceeds(getDoc(doc(as('kasir'), 'employees/ani')));
    await assertFails(getDoc(doc(as('kasir'), 'employee_pay/ani')));
    await assertSucceeds(getDoc(doc(as('owner'), 'employee_pay/ani')));
    await assertFails(
      updateDoc(doc(as('kasir'), 'employees/ani'), { name: 'Budi' }),
    );
  });
  it('jam masuk tidak bisa dimundurkan kasir', async () => {
    const ref = doc(as('kasir'), 'attendances/ani_2027-01-02');
    await assertSucceeds(setDoc(ref, present('a')));
    await assertSucceeds(updateDoc(ref, { out_at: '2027-01-02T09:00:00Z' }));
    await assertFails(updateDoc(ref, { in_at: '2027-01-02T00:00:00Z' }));
    await assertSucceeds(
      updateDoc(doc(as('admin'), 'attendances/ani_2027-01-02'), {
        in_at: '2027-01-02T00:00:00Z',
      }),
    );
  });
  it('satu catatan per orang per hari, di outlet sendiri', async () => {
    await assertFails(
      setDoc(doc(as('kasir'), 'attendances/lain'), present('a')),
    );
    await assertFails(
      setDoc(doc(as('kasir'), 'attendances/ani_2027-01-02'), present('b')),
    );
  });
});

describe('mutasi, harga terjadwal, dan tagihan rutin', () => {
  const move = { from_outlet_id: 'a', to_outlet_id: 'b', lines: [] };
  it('mutasi hanya untuk pengelola semua outlet dan tidak bisa dihapus', async () => {
    await assertSucceeds(setDoc(doc(as('admin'), 'stock_transfers/1'), move));
    await assertFails(setDoc(doc(as('penagih'), 'stock_transfers/2'), move));
    await assertFails(
      setDoc(doc(as('admin'), 'stock_transfers/3'), {
        ...move,
        to_outlet_id: 'a',
      }),
    );
    await assertFails(deleteDoc(doc(as('admin'), 'stock_transfers/1')));
  });
  it('kasir membaca harga terjadwal tanpa bisa mengubahnya', async () => {
    await assertSucceeds(getDocs(collection(as('kasir'), 'price_rules')));
    await assertFails(
      setDoc(doc(as('kasir'), 'price_rules/1'), { name: 'Gratis' }),
    );
    await assertSucceeds(
      setDoc(doc(as('admin'), 'price_rules/1'), { name: 'Jam tenang' }),
    );
  });
  it('tagihan rutin tertutup untuk akun outlet', async () => {
    await assertFails(getDocs(collection(as('penagih'), 'recurring_bills')));
    await assertSucceeds(getDocs(collection(as('owner'), 'recurring_bills')));
    expect(accountDoc('owner').grants).toContain('expenses:edit');
  });
});
