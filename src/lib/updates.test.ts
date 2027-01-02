import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { version as installed } from '../../package.json';

const HASH = 'b'.repeat(64);
const next = installed.replace(/^\d+/, (major) => String(Number(major) + 1));
const body = (version: string) => ({
  tag_name: `v${version}`,
  body: '- Uji',
  published_at: '2027-01-05T00:00:00Z',
  assets: [
    {
      name: `moora-pos-${version}.apk`,
      size: 10,
      digest: `sha256:${HASH}`,
      browser_download_url: `https://github.com/theahmadbasith/Moora/releases/download/v${version}/moora-pos-${version}.apk`,
    },
  ],
});
const answer = (status: number, json: unknown = {}) =>
  vi.fn(async () => ({ ok: status === 200, status, json: async () => json }));

/** Modulnya menyimpan keadaan, jadi dimuat ulang untuk tiap uji. */
const load = async () => {
  vi.resetModules();
  return import('./updates');
};

type Call = (id: string, method: string, args: string) => void;
/** Jembatan Android tiruan. Jawabannya dikirim lewat __mooraNative seperti kode aslinya. */
function bridge(answers: Record<string, unknown>) {
  const calls: [string, unknown][] = [];
  const call: Call = (id, method, args) => {
    calls.push([method, JSON.parse(args)]);
    const value = answers[method];
    queueMicrotask(() =>
      (window as any).__mooraNative(
        id,
        !(value instanceof Error),
        value instanceof Error ? value.message : (value ?? true),
      ),
    );
  };
  (window as any).MooraNative = { call };
  return calls;
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
});
afterEach(() => {
  delete (window as any).MooraNative;
  // Penerima jawaban menempel di window dan masih milik modul dari uji sebelumnya.
  delete (window as any).__mooraNative;
  delete (window as any).__mooraUpdate;
  vi.unstubAllGlobals();
});

describe('memeriksa pembaruan', () => {
  it('menemukan versi yang lebih baru', async () => {
    vi.stubGlobal('fetch', answer(200, body(next)));
    const { checkForUpdate, updateState } = await load();
    expect(await checkForUpdate()).toBe(true);
    expect(updateState()).toMatchObject({ step: 'tersedia' });
    expect(updateState().release?.version).toBe(next);
  });

  it('menyatakan sudah terbaru', async () => {
    vi.stubGlobal('fetch', answer(200, body(installed)));
    const { checkForUpdate, updateState } = await load();
    expect(await checkForUpdate()).toBe(false);
    expect(updateState().step).toBe('terbaru');
  });

  it('menganggap belum ada rilis sebagai sudah terbaru', async () => {
    vi.stubGlobal('fetch', answer(404));
    const { checkForUpdate, updateState } = await load();
    await checkForUpdate();
    expect(updateState().step).toBe('terbaru');
  });

  it('menjelaskan batas pemeriksaan GitHub', async () => {
    vi.stubGlobal('fetch', answer(403));
    const { checkForUpdate, updateState } = await load();
    await checkForUpdate();
    expect(updateState().error).toMatch(/Terlalu sering/);
  });

  it('diam saja bila pemeriksaan otomatis gagal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('putus');
      }),
    );
    const { checkForUpdate, updateState } = await load();
    await checkForUpdate(true);
    expect(updateState()).toMatchObject({ step: 'diam', error: '' });
  });

  it('tidak bertanya lagi sebelum enam jam pada pemeriksaan otomatis', async () => {
    const fetch = answer(200, body(next));
    vi.stubGlobal('fetch', fetch);
    const { checkForUpdate } = await load();
    await checkForUpdate(true);
    expect(await checkForUpdate(true)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    await checkForUpdate();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('mengingat pembaruan setelah aplikasi dibuka ulang', async () => {
    vi.stubGlobal('fetch', answer(200, body(next)));
    await (await load()).checkForUpdate();
    expect((await load()).updateState().step).toBe('tersedia');
  });
});

describe('memasang pembaruan di Android', () => {
  const ready = async (answers: Record<string, unknown>) => {
    vi.stubGlobal('fetch', answer(200, body(next)));
    const calls = bridge(answers);
    const updates = await load();
    await updates.checkForUpdate();
    return { updates, calls };
  };

  it('meminta izin dulu sebelum mengunduh', async () => {
    const { updates, calls } = await ready({ 'update.allowed': false });
    await updates.installUpdate();
    expect(updates.updateState().step).toBe('butuh-izin');
    expect(calls.map(([method]) => method)).not.toContain('update.install');
  });

  it('mengirim alamat dan sidik jari ke kode Android', async () => {
    const { updates, calls } = await ready({ 'update.allowed': true });
    await updates.installUpdate();
    const [, sent] = calls.find(([method]) => method === 'update.install')!;
    expect(sent).toMatchObject({ sha256: HASH });
    expect(updates.updateState().step).toBe('memasang');
  });

  it('kembali menawarkan bila pemasangan dibatalkan', async () => {
    const { updates } = await ready({ 'update.allowed': true });
    await updates.installUpdate();
    (window as any).__mooraUpdate({ status: 'batal' });
    expect(updates.updateState().step).toBe('tersedia');
  });

  it('menampilkan penyebab kegagalan unduhan', async () => {
    const { updates } = await ready({
      'update.allowed': true,
      'update.install': new Error('Unduhan terputus.'),
    });
    await updates.installUpdate();
    expect(updates.updateState()).toMatchObject({
      step: 'gagal',
      error: 'Unduhan terputus.',
    });
  });
});

it('tidak memasang apa pun di browser', async () => {
  vi.stubGlobal('fetch', answer(200, body(next)));
  const { checkForUpdate, installUpdate, updateState } = await load();
  await checkForUpdate();
  await installUpdate();
  expect(updateState().step).toBe('gagal');
});

describe('memperbarui dari notifikasi', () => {
  it('membuka jendela lalu langsung mengunduh', async () => {
    vi.stubGlobal('fetch', answer(200, body(next)));
    const calls = bridge({ 'update.allowed': true });
    const { startUpdate, updateState } = await load();
    await startUpdate();
    expect(updateState().open).toBe(true);
    expect(calls.map(([method]) => method)).toContain('update.install');
  });

  it('melanjutkan sendiri setelah izin diberikan', async () => {
    vi.stubGlobal('fetch', answer(200, body(next)));
    const answers: Record<string, unknown> = { 'update.allowed': false };
    const calls = bridge(answers);
    const { startUpdate, resumeUpdate, updateState } = await load();
    await startUpdate();
    expect(updateState().step).toBe('butuh-izin');
    await resumeUpdate();
    expect(calls.map(([method]) => method)).not.toContain('update.install');
    answers['update.allowed'] = true;
    await resumeUpdate();
    expect(calls.map(([method]) => method)).toContain('update.install');
  });

  it('meminta Android mengabarkan versi baru, dan diam bila sudah terbaru', async () => {
    const calls = bridge({});
    vi.stubGlobal('fetch', answer(200, body(installed)));
    const old = await load();
    await old.checkForUpdate();
    await old.announceUpdate();
    expect(calls).toEqual([]);
    vi.stubGlobal('fetch', answer(200, body(next)));
    const { checkForUpdate, announceUpdate } = await load();
    await checkForUpdate();
    await announceUpdate();
    expect(calls).toEqual([['update.announce', { version: next }]]);
  });

  it('hanya mengenali alamatnya sendiri', async () => {
    const { isUpdateLink } = await load();
    expect(isUpdateLink('/admin?pembaruan=1')).toBe(true);
    expect(isUpdateLink('/admin')).toBe(false);
    expect(isUpdateLink(null)).toBe(false);
  });
});
