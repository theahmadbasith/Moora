import { execFileSync } from 'node:child_process';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';

const project = process.env.GCLOUD_PROJECT || 'demo-moora';
const app = initializeApp({ projectId: project }, 'migrasi');
const db = getFirestore(app);
const run = (tool: string, ...args: string[]) =>
  execFileSync('node', [`tools/${tool}.mjs`, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GCLOUD_PROJECT: project,
      MOORA_OWNER_PASSWORD: 'rahasia-tes-1',
    },
  });
const all = async (name: string) =>
  (await db.collection(name).get()).docs.map(
    (d) => ({ ...d.data(), id: d.id }) as any,
  );

/** Bentuk data toko lama sebelum Moora. */
const old: Record<string, object> = {
  'store_settings/1': {
    store_name: 'Toko Lama',
    address: 'Jl. Lama',
    phone: '0812',
    enable_kitchen: true,
    customer_url: 'https://lama.example',
    tables: ['Lantai 1 - 1'],
    table_areas: ['Lantai 1'],
  },
  'products/p1': { name: 'Teh', price: 5000, hpp: 2000, stock: 7 },
  'products/p2': {
    name: 'Jasa',
    price: 9000,
    hpp: 0,
    stock: 0,
    track_stock: false,
  },
  'transactions/t1': {
    id: 't1',
    date: '2026-12-31T18:30:00.000Z',
    status: 'lunas',
    total: 10000,
    profit: 6000,
    kitchen_status: 'diantarkan',
  },
  'transactions/t2': {
    id: 't2',
    date: '2027-01-01T03:00:00.000Z',
    status: 'batal',
    total: 9000,
    profit: 9000,
  },
  'transaction_items/i1': {
    transaction_id: 't1',
    product_id: 'p1',
    product_name: 'Teh',
    quantity: 2,
    price: 5000,
    hpp: 2000,
    subtotal: 10000,
  },
  'transaction_items/i2': {
    transaction_id: 't2',
    product_id: 'p2',
    product_name: 'Jasa',
    quantity: 1,
    price: 9000,
    hpp: 0,
    subtotal: 9000,
  },
  'users/u1': {
    username: 'Admin',
    password: 'sandi-admin',
    role: 'admin',
    name: 'Admin',
  },
  'users/u2': { username: 'dapur1', password: 'sandi-dapur', role: 'dapur' },
  'banners/b': { title: 'Promo' },
};

describe('memindahkan data lama', () => {
  beforeAll(async () => {
    await fetch(
      `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`,
      { method: 'DELETE' },
    );
    await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${project}/accounts`,
      { method: 'DELETE', headers: { Authorization: 'Bearer owner' } },
    );
    await Promise.all(
      Object.entries(old).map(([path, data]) => db.doc(path).set(data)),
    );
  });

  it('pemeriksaan tidak mengubah apa pun', async () => {
    expect(run('migrate')).toContain('Belum ada yang diubah');
    expect(await all('outlets')).toHaveLength(0);
  });

  it('memindahkan transaksi, stok, dan ringkasan, serta aman diulang', async () => {
    const args = ['--apply', '--brand=Moora', '--outlet=Pusat', '--code=PST'];
    run('migrate', ...args);
    run('migrate', ...args);
    const [outlet] = await all('outlets');
    expect(outlet).toMatchObject({
      name: 'Pusat',
      code: 'PST',
      kitchen_enabled: true,
      self_order_enabled: true,
      tables: ['Lantai 1 - 1'],
    });
    const orders = await all('transactions');
    // 18.30 UTC sudah masuk tanggal berikutnya di WIB.
    expect(orders.find((o) => o.id === 't1')).toMatchObject({
      outlet_id: outlet.id,
      business_date: '2027-01-01',
      revision: 1,
      total: 10000,
      items: [{ product_id: 'p1', quantity: 2, track_stock: true }],
    });
    expect(await all('daily_stats')).toEqual([
      {
        id: `${outlet.id}_2027-01-01`,
        outlet_id: outlet.id,
        date: '2027-01-01',
        total: 10000,
        profit: 6000,
        count: 1,
        void_count: 1,
      },
    ]);
    expect(
      (await all('outlet_products')).map((p) => [p.product_id, p.stock]).sort(),
    ).toEqual([
      ['p1', 7],
      ['p2', 0],
    ]);
    expect(await all('transaction_items')).toHaveLength(2);
  }, 60_000);

  it('akun lama bisa masuk dengan kata sandi yang sama', async () => {
    run('setup-accounts', '--apply', '--owner=pemilik');
    const accounts = await all('accounts');
    expect(accounts.map((a) => [a.username, a.role]).sort()).toEqual([
      ['admin', 'admin'],
      ['dapur1', 'dapur'],
      ['pemilik', 'owner'],
    ]);
    expect(accounts.find((a) => a.username === 'dapur1').outlet_ids).toEqual([
      (await all('outlets'))[0].id,
    ]);
    const { email } = await getAuth(app).getUser('u1');
    const login = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'sandi-admin' }),
      },
    );
    expect(login.ok).toBe(true);
  }, 60_000);
});
