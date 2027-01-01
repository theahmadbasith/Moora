/** Hak akses untuk perangkat notifikasi, panggilan pelayan, banner, dan pengaturan self order. */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { accountDoc } from './seed';

let env: RulesTestEnvironment;
const as = (uid: string) =>
  env.authenticatedContext(uid).firestore() as unknown as Firestore;
const anon = () =>
  env.unauthenticatedContext().firestore() as unknown as Firestore;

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
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore;
    const accounts = {
      bos: accountDoc('owner'),
      admin: accountDoc('admin'),
      kasir: accountDoc('kasir', ['a']),
      // Kasir kepercayaan yang diberi hak mengatur self order outletnya.
      penata: accountDoc('kasir', ['a'], { a: { selfOrder: 'edit' } }),
      tetangga: accountDoc('kasir', ['b']),
    };
    for (const [uid, account] of Object.entries(accounts))
      await setDoc(doc(db, `accounts/${uid}`), account);
    for (const id of ['a', 'b'])
      await setDoc(doc(db, `outlets/${id}`), {
        name: id,
        is_active: true,
        self_order_enabled: id === 'a',
        tables: [],
      });
    await setDoc(doc(db, 'banners/a'), { title: 'Promo', outlet_id: 'a' });
    await setDoc(doc(db, 'waiter_calls/a'), { outlet_id: 'a', table: '1' });
    await setDoc(doc(db, 'devices/hp'), device('kasir'));
  });
});

const device = (uid: string, extra: object = {}) => ({
  uid,
  token: 'alamat-fcm',
  platform: 'android',
  updated_at: '2027-01-02T00:00:00Z',
  ...extra,
});

describe('perangkat notifikasi', () => {
  it('akun mendaftarkan perangkatnya sendiri', async () => {
    await assertSucceeds(
      setDoc(doc(as('kasir'), 'devices/baru'), device('kasir')),
    );
  });
  it('tidak bisa mendaftarkan perangkat atas nama akun lain', async () => {
    await assertFails(setDoc(doc(as('kasir'), 'devices/x'), device('admin')));
    await assertFails(setDoc(doc(anon(), 'devices/x'), device('kasir')));
  });
  it('kolom tambahan dan alamat yang kepanjangan ditolak', async () => {
    await assertFails(
      setDoc(doc(as('kasir'), 'devices/x'), device('kasir', { role: 'admin' })),
    );
    await assertFails(
      setDoc(
        doc(as('kasir'), 'devices/x'),
        device('kasir', { token: 'a'.repeat(400) }),
      ),
    );
  });
  it('alamat perangkat tidak bisa dibaca siapa pun, termasuk admin', async () => {
    await assertFails(getDoc(doc(as('kasir'), 'devices/hp')));
    await assertFails(getDoc(doc(as('admin'), 'devices/hp')));
  });
  it('saat ganti akun, perangkat yang sama berpindah ke akun baru', async () => {
    await assertSucceeds(
      setDoc(doc(as('tetangga'), 'devices/hp'), device('tetangga')),
    );
  });
  it('hanya pemiliknya yang bisa menghapus', async () => {
    await assertFails(deleteDoc(doc(as('tetangga'), 'devices/hp')));
    await assertSucceeds(deleteDoc(doc(as('kasir'), 'devices/hp')));
    await assertSucceeds(deleteDoc(doc(as('kasir'), 'devices/belum-ada')));
  });
});

describe('panggilan pelayan', () => {
  it('terlihat dan bisa diselesaikan oleh outletnya saja', async () => {
    await assertFails(getDoc(doc(as('tetangga'), 'waiter_calls/a')));
    await assertSucceeds(getDoc(doc(as('kasir'), 'waiter_calls/a')));
    await assertFails(deleteDoc(doc(as('tetangga'), 'waiter_calls/a')));
    await assertSucceeds(deleteDoc(doc(as('kasir'), 'waiter_calls/a')));
  });
  it('tidak bisa dipalsukan dari aplikasi', async () => {
    await assertFails(
      setDoc(doc(as('kasir'), 'waiter_calls/b'), { outlet_id: 'a' }),
    );
    await assertFails(
      setDoc(doc(anon(), 'waiter_calls/b'), { outlet_id: 'a' }),
    );
  });
});

describe('pengaturan self order', () => {
  it('pemegang hak mengatur isi dan kartu QR outletnya', async () => {
    await assertSucceeds(
      updateDoc(doc(as('penata'), 'outlets/a'), {
        qr_card: { title: 'Pindai untuk pesan' },
        tables: ['Teras - 1'],
        self_order_open: false,
      }),
    );
  });
  it('menyalakan fiturnya tetap hak admin', async () => {
    await assertFails(
      updateDoc(doc(as('penata'), 'outlets/a'), { self_order_enabled: false }),
    );
    await assertSucceeds(
      updateDoc(doc(as('admin'), 'outlets/a'), { self_order_enabled: false }),
    );
  });
  it('outlet lain dan kasir biasa tidak bisa mengubahnya', async () => {
    await assertFails(
      updateDoc(doc(as('penata'), 'outlets/b'), { self_order_open: false }),
    );
    await assertFails(
      updateDoc(doc(as('kasir'), 'outlets/a'), { self_order_open: false }),
    );
  });
});

describe('banner', () => {
  it('pemegang hak mengelola banner outletnya', async () => {
    const db = as('penata');
    await assertSucceeds(
      setDoc(doc(db, 'banners/baru'), { title: 'Baru', outlet_id: 'a' }),
    );
    await assertSucceeds(updateDoc(doc(db, 'banners/a'), { title: 'Ganti' }));
    await assertSucceeds(deleteDoc(doc(db, 'banners/baru')));
  });
  it('banner tidak bisa dipindahkan ke outlet lain', async () => {
    await assertFails(
      updateDoc(doc(as('penata'), 'banners/a'), { outlet_id: 'b' }),
    );
  });
  it('kasir tanpa hak hanya bisa melihat, pengunjung tidak sama sekali', async () => {
    await assertSucceeds(getDoc(doc(as('kasir'), 'banners/a')));
    await assertFails(
      updateDoc(doc(as('kasir'), 'banners/a'), { title: 'Ganti' }),
    );
    await assertFails(getDoc(doc(anon(), 'banners/a')));
  });
});
