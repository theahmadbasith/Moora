import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { accountDoc } from './seed';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const PROJECT = 'demo-moora';
const PASSWORD = 'rahasia123';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8188';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9199';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
};
vi.stubGlobal('localStorage', memory());
vi.stubGlobal('sessionStorage', memory());

/** Kode aplikasi yang sebenarnya, tersambung ke emulator Auth dan Firestore. */
const { login, logout, watchAccount } = await import('@/features/auth/auth');
const { listAccounts, saveAccount, saveOutlet } =
  await import('@/data/accounts');
const { auth, db } = await import('@/lib/firebase');

let app: App;
let root: Firestore;
const wipe = () =>
  Promise.all([
    fetch(
      `http://127.0.0.1:8188/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
      { method: 'DELETE' },
    ),
    fetch(`http://127.0.0.1:9199/emulator/v1/projects/${PROJECT}/accounts`, {
      method: 'DELETE',
    }),
  ]);
const logins = async () => (await getAuth(app).listUsers()).users.length;
const data = async (path: string) => (await root.doc(path).get()).data();

beforeAll(() => {
  app = initializeApp({ projectId: PROJECT }, 'tes-akun');
  root = getFirestore(app);
});
afterAll(async () => {
  await logout();
  await deleteApp(app);
});
beforeEach(async () => {
  await logout();
  await wipe();
  await root.doc('brands/teh').set({ name: 'Kedai Kopi' });
  await root.doc('outlets/a').set({ name: 'A', code: 'A', is_active: true });
  await root.doc('outlets/b').set({ name: 'B', code: 'B', is_active: true });
  for (const [uid, username, role, outlets] of [
    ['own', 'bos', 'owner', []],
    ['adm', 'admin', 'admin', []],
    ['k1', 'kasir1', 'kasir', ['a']],
  ] as const) {
    const email = `${uid}@akun.moora`;
    await getAuth(app).createUser({ uid, email, password: PASSWORD });
    await root
      .doc(`accounts/${uid}`)
      .set({ ...accountDoc(role, [...outlets]), username, name: username });
    await root.doc(`usernames/${username}`).set({ uid, email });
  }
});

const outlet = {
  brandId: 'teh',
  name: 'Kedai Kopi 2',
  code: 'tw-2',
  isActive: true,
};
const account = {
  username: 'KedaiKopi2',
  name: 'Kasir TW2',
  role: 'kasir' as const,
  password: 'password8',
};
const menu = [
  { productId: 'p1', isActive: true, price: 6000, stock: 50, minStock: 5 },
  { productId: 'p2', isActive: false, price: null, stock: 0, minStock: 0 },
];

describe('login', () => {
  it('opens a session without any server', async () => {
    expect(await login(' Kasir1 ', PASSWORD)).toMatchObject({
      uid: 'k1',
      role: 'kasir',
      outletId: 'a',
    });
    expect((await getDoc(doc(db, 'brands/teh'))).exists()).toBe(true);
  });
  it('gives the same answer for a wrong name and a wrong password', async () => {
    await expect(login('admin', 'salah1234')).rejects.toThrow(
      'Username atau password salah.',
    );
    await expect(login('tidakada', PASSWORD)).rejects.toThrow(
      'Username atau password salah.',
    );
    await expect(login('a/b', PASSWORD)).rejects.toThrow(
      'Username atau password salah.',
    );
  });
  it('refuses disabled accounts and outlets, and leaves nobody signed in', async () => {
    await root.doc('outlets/a').update({ is_active: false });
    await expect(login('kasir1', PASSWORD)).rejects.toThrow(
      'Outlet ini sedang tidak aktif.',
    );
    await root.doc('accounts/k1').update({ is_active: false });
    await expect(login('kasir1', PASSWORD)).rejects.toThrow(
      'Akun ini tidak aktif.',
    );
    expect(auth.currentUser).toBeNull();
  });
  it('ends an open session and its access as soon as the account is disabled', async () => {
    await login('kasir1', PASSWORD);
    const ended = new Promise<void>((done) => watchAccount('k1', done));
    await root.doc('accounts/k1').update({ is_active: false });
    await ended;
    await vi.waitFor(() => expect(auth.currentUser).toBeNull());
    expect(localStorage.getItem('admin_auth')).toBeNull();
  });
});

describe('outlet setup', () => {
  beforeEach(async () => {
    await login('admin', PASSWORD);
  });

  it('creates outlet, login and menu together', async () => {
    const r = await saveOutlet({ outlet, account, menu });
    expect(auth.currentUser?.uid).toBe('adm');
    expect(await data(`outlets/${r.outletId}`)).toMatchObject({
      code: 'TW2',
      brand_id: 'teh',
    });
    expect(await data(`outlet_products/${r.outletId}_p1`)).toMatchObject({
      price: 6000,
      stock: 50,
      is_active: true,
    });
    expect(await login('kedaikopi2', 'password8')).toMatchObject({
      uid: r.accountId,
      outletId: r.outletId,
    });
  });
  it('leaves nothing behind when the username is taken', async () => {
    await expect(
      saveOutlet({ outlet, account: { ...account, username: 'admin' }, menu }),
    ).rejects.toThrow('Username sudah dipakai.');
    expect((await root.collection('outlets').get()).size).toBe(2);
    expect((await root.collection('outlet_products').get()).size).toBe(0);
    expect(await logins()).toBe(3);
  });
  it('saves a full menu and edits it without resetting running stock', async () => {
    const big = Array.from({ length: 400 }, (_, i) => ({
      ...menu[0],
      productId: `p${i}`,
    }));
    const r = await saveOutlet({ outlet, account, menu: big });
    await root.doc(`outlet_products/${r.outletId}_p1`).update({ stock: 12 });
    await saveOutlet({
      outlet: { ...outlet, id: r.outletId, name: 'Baru' },
      menu: [{ ...menu[0], price: 7000 }],
    });
    expect(await data(`outlet_products/${r.outletId}_p1`)).toMatchObject({
      price: 7000,
      stock: 12,
    });
  });
  it('refuses a code already in use, and is closed to owners and outlets', async () => {
    await expect(
      saveOutlet({ outlet: { ...outlet, code: 'a' } }),
    ).rejects.toThrow('Kode outlet sudah dipakai.');
    for (const name of ['bos', 'kasir1']) {
      await login(name, PASSWORD);
      await expect(saveOutlet({ outlet })).rejects.toThrow('Akses ditolak.');
    }
  });
});

describe('accounts', () => {
  it('are listed for admins and permitted owners, never for cashiers', async () => {
    await login('admin', PASSWORD);
    expect((await listAccounts()).map((a) => a.id)).toEqual([
      'adm',
      'own',
      'k1',
    ]);
    await login('kasir1', PASSWORD);
    await expect(listAccounts()).rejects.toThrow('Akses ditolak.');
    await login('bos', PASSWORD);
    expect(await listAccounts()).toHaveLength(3);
  });
  it('are written by admins only', async () => {
    for (const name of ['bos', 'kasir1']) {
      await login(name, PASSWORD);
      await expect(
        saveAccount({ ...account, outletIds: ['a'] }),
      ).rejects.toThrow('Akses ditolak.');
      await expect(
        updateDoc(doc(db, `accounts/${auth.currentUser!.uid}`), {
          role: 'admin',
        }),
      ).rejects.toThrow();
      await expect(
        setDoc(doc(db, 'usernames/admin'), {
          uid: auth.currentUser!.uid,
          email: 'x@akun.moora',
        }),
      ).rejects.toThrow();
    }
    expect(await logins()).toBe(3);
  });
  it('keep the last admin from locking itself out', async () => {
    await login('admin', PASSWORD);
    await expect(
      updateDoc(doc(db, 'accounts/adm'), { role: 'owner' }),
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(db, 'accounts/adm'), { is_active: false }),
    ).rejects.toThrow();
    await expect(deleteDoc(doc(db, 'accounts/adm'))).rejects.toThrow();
  });
  it('carry different features per outlet, and take effect without a new login', async () => {
    await login('admin', PASSWORD);
    await saveAccount({
      id: 'k1',
      username: 'kasir1',
      name: 'K',
      role: 'kasir',
      outletIds: ['a', 'b'],
      access: {
        a: { cashier: 'edit', expenses: 'edit' },
        b: { expenses: 'view' },
      },
    });
    expect(await data('accounts/k1')).toMatchObject({
      outlet_ids: ['a', 'b'],
      grants: [
        'cashier:edit',
        'cashier:view',
        'expenses:edit',
        'expenses:view',
      ],
    });
    expect(await login('kasir1', PASSWORD)).toMatchObject({
      outletIds: ['a', 'b'],
      outletId: 'a',
    });
    await setDoc(doc(db, 'expenses/1'), { outlet_id: 'a', amount: 1000 });
    await expect(
      setDoc(doc(db, 'expenses/2'), { outlet_id: 'b', amount: 1000 }),
    ).rejects.toThrow();
    await root
      .doc('accounts/k1')
      .update({ 'access.a': {}, grants: ['expenses:view'] });
    await expect(
      setDoc(doc(db, 'expenses/3'), { outlet_id: 'a', amount: 1000 }),
    ).rejects.toThrow();
  });
  it('need an outlet for cashier and kitchen', async () => {
    await login('admin', PASSWORD);
    await expect(saveAccount({ ...account, role: 'dapur' })).rejects.toThrow(
      'Pilih minimal satu outlet',
    );
    expect(await logins()).toBe(3);
  });
  it('gives no rights to a stranger who signs up or to an outlet that edits itself', async () => {
    await login('kasir1', PASSWORD);
    await expect(
      updateDoc(doc(db, 'accounts/k1'), { role: 'admin', outlet_ids: [] }),
    ).rejects.toThrow();
    await root.doc('accounts/k1').delete();
    await expect(getDocs(collection(db, 'products'))).rejects.toThrow();
    const batch = writeBatch(db);
    batch.set(doc(db, 'accounts/k1'), {
      ...accountDoc('admin'),
      username: 'x',
    });
    batch.set(doc(db, 'usernames/x'), { uid: 'k1', email: 'x@akun.moora' });
    await expect(batch.commit()).rejects.toThrow();
  });
  it('replaces a forgotten password and cuts off the old login', async () => {
    await login('admin', PASSWORD);
    const { id } = await saveAccount({
      id: 'k1',
      username: 'kasir1',
      name: 'K',
      role: 'kasir',
      outletIds: ['a'],
      password: 'sandibaru1',
    });
    expect(id).not.toBe('k1');
    expect(await data('accounts/k1')).toBeUndefined();
    await expect(login('kasir1', PASSWORD)).rejects.toThrow(
      'Username atau password salah.',
    );
    expect(await login('kasir1', 'sandibaru1')).toMatchObject({
      uid: id,
      outletId: 'a',
    });
  });
  it('renames an account and frees the old name, keeping its password', async () => {
    await login('admin', PASSWORD);
    await saveAccount({
      id: 'k1',
      username: 'kasir.baru',
      name: 'K',
      role: 'kasir',
      outletIds: ['a'],
    });
    expect(await data('usernames/kasir1')).toBeUndefined();
    expect(await login('kasir.baru', PASSWORD)).toMatchObject({ uid: 'k1' });
  });
  it('changes the own password without losing the session', async () => {
    await login('admin', PASSWORD);
    await saveAccount({
      id: 'adm',
      username: 'admin',
      name: 'Admin',
      role: 'admin',
      password: 'sandibaru1',
    });
    expect(auth.currentUser?.uid).toBe('adm');
    expect(await login('admin', 'sandibaru1')).toMatchObject({ uid: 'adm' });
  });
});

describe('Midtrans key', () => {
  it('is written by admins only and read by those who take payments', async () => {
    await login('admin', PASSWORD);
    await setDoc(doc(db, 'private/midtrans'), { server_key: 'x' });
    await login('kasir1', PASSWORD);
    expect((await getDoc(doc(db, 'private/midtrans'))).data()).toEqual({
      server_key: 'x',
    });
    await expect(
      setDoc(doc(db, 'private/midtrans'), { server_key: 'y' }),
    ).rejects.toThrow();
    await login('bos', PASSWORD);
    await expect(getDoc(doc(db, 'private/midtrans'))).rejects.toThrow();
  });
});
