import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));
vi.mock('@/lib/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  getDocs: vi.fn(async () => ({
    docs: [{ data: () => ({ customer_url: 'https://pesan.contoh.id' }) }],
  })),
}));

const KEY = 'moora_kabar_pelanggan';
const reply = (body: object, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});
const load = async () => {
  vi.resetModules();
  return import('./customer-notice');
};
const waiting = () => JSON.parse(localStorage.getItem(KEY) || '[]');

let stop: (() => void) | undefined;
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  vi.stubEnv('VITE_APP_URL', 'https://moora.contoh.id');
  vi.useFakeTimers();
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('kabar ke pelanggan', () => {
  it('terkirim sekali lalu antreannya kosong', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
      reply({ sent: true, stage: 'siap', retry: false }),
    );
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(700_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe('https://pesan.contoh.id/api/ready');
    expect(waiting()).toEqual([]);
  });

  it('diulang setelah jaringan gagal', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('putus'))
      .mockRejectedValueOnce(new Error('putus'))
      .mockResolvedValue(reply({ sent: true, stage: 'siap', retry: false }));
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(10);
    expect(waiting()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(waiting()).toEqual([]);
  });

  it('menunggu sampai server melihat tahap yang sama', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        reply({ sent: false, stage: 'dimasak', retry: false }),
      )
      .mockResolvedValue(reply({ sent: true, stage: 'siap', retry: false }));
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('menyerah setelah kabarnya basi', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('putus'));
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(3_600_000);
    // Tujuh kali percobaan, masing-masing ke dua pengirim.
    expect(fetch).toHaveBeenCalledTimes(14);
    expect(waiting()).toEqual([]);
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['terputus', () => Promise.reject(new Error('putus'))],
    ['bermasalah', async () => reply({ error: 'rusak' }, 500)],
    ['gagal mengirim', async () => reply({ stage: 'siap', retry: true })],
    [
      'belum terpasang',
      async () => ({
        ok: false,
        status: 404,
        json: () => Promise.reject(new SyntaxError('bukan JSON')),
      }),
    ],
  ])('memakai pengirim cadangan saat yang utama %s', async (_name, broken) => {
    const fetch = vi.fn((url: string) =>
      url.startsWith('https://pesan.')
        ? broken()
        : Promise.resolve(reply({ sent: true, stage: 'siap', retry: false })),
    );
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(700_000);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://pesan.contoh.id/api/ready',
      'https://moora.contoh.id/api/ready',
    ]);
    expect(waiting()).toEqual([]);
  });

  it('tidak mengulang permintaan yang ditolak', async () => {
    const fetch = vi.fn(async () => reply({ error: 'tidak ada' }, 404));
    vi.stubGlobal('fetch', fetch);
    (await load()).tellCustomer('a', 'siap');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('hanya menyimpan tahap terakhir tiap pesanan', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const { tellCustomer } = await load();
    tellCustomer('a', 'dimasak');
    tellCustomer('b', 'dimasak');
    tellCustomer('a', 'siap');
    expect(waiting().map((w: any) => [w.id, w.stage])).toEqual([
      ['b', 'dimasak'],
      ['a', 'siap'],
    ]);
  });

  it('melanjutkan antrean setelah aplikasi dibuka ulang', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify([{ id: 'a', stage: 'siap', tries: 1, next: 0 }]),
    );
    const fetch = vi.fn(async () =>
      reply({ sent: true, stage: 'siap', retry: false }),
    );
    vi.stubGlobal('fetch', fetch);
    stop = (await load()).startCustomerNotices();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
