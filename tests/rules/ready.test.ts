import { initializeApp, deleteApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const send = vi.hoisted(() => vi.fn());
vi.mock('firebase-admin/messaging', () => ({
  getMessaging: () => ({ sendEachForMulticast: send }),
}));
import { tellCustomer } from '../../server/customer-notice';

const ID = '11111111-1111-4111-8111-111111111111';
let app: App;
let db: Firestore;
beforeAll(() => {
  app = initializeApp({ projectId: 'demo-moora' }, 'kabar-cadangan');
  db = getFirestore(app);
});
afterAll(() => deleteApp(app));
beforeEach(async () => {
  send.mockReset();
  send.mockImplementation(async ({ tokens }: { tokens: string[] }) => ({
    successCount: tokens.length,
    responses: tokens.map(() => ({ success: true })),
  }));
  await Promise.all([
    db.doc(`transactions/${ID}`).set({
      source: 'self_order',
      outlet_id: 'a',
      status: 'lunas',
      kitchen_status: 'siap',
      queue_number: 7,
      table_number: 'Teras - 3',
    }),
    db.doc('outlets/a').set({ name: 'A' }),
    db.doc(`self_order_private/${ID}`).set({ tokens: ['hp', 'tablet'] }),
  ]);
});

describe('pengirim cadangan kabar pelanggan', () => {
  it('mengirim tahap dari database ke semua perangkat', async () => {
    expect(await tellCustomer(db, ID)).toEqual({
      sent: true,
      stage: 'siap',
      retry: false,
    });
    expect(send.mock.calls[0][0]).toMatchObject({
      tokens: ['hp', 'tablet'],
      data: { title: 'Pesanan Anda siap', tag: ID, stage: 'siap' },
    });
  });

  it('tidak mengulang kabar yang sudah dikirim server utama', async () => {
    await db
      .doc(`self_order_private/${ID}`)
      .set({ told: { siap: 'sudah' } }, { merge: true });
    expect(await tellCustomer(db, ID)).toMatchObject({
      sent: false,
      stage: 'siap',
      retry: false,
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('dua permintaan bersamaan hanya mengirim satu kali', async () => {
    await Promise.all([tellCustomer(db, ID), tellCustomer(db, ID)]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('melepas tandanya saat gagal supaya bisa dicoba lagi', async () => {
    send.mockRejectedValueOnce(new Error('FCM mati'));
    expect(await tellCustomer(db, ID)).toMatchObject({ retry: true });
    expect(await tellCustomer(db, ID)).toMatchObject({ sent: true });
  });
});
