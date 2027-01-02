/** Pembaruan aplikasi Android dan Windows dari rilis GitHub. Versi web selalu terbaru, jadi tidak memakainya. */
import { useSyncExternalStore } from 'react';
import { version as installed } from '../../package.json';
import {
  isNewer,
  readRelease,
  type Release,
  type UpdateTarget,
} from '@/domain/release';
import { getPlatform, isTauri } from './native';
import { callNative, hasNativeBridge } from './native-bridge';

const API = 'https://api.github.com/repos/theahmadbasith/Moora/releases/latest';
const KEY = 'moora_pembaruan';
/** GitHub membatasi 60 pertanyaan per jam untuk satu alamat internet, dan satu outlet bisa punya banyak tablet. */
const EVERY_MS = 6 * 60 * 60_000;

export type UpdateStep =
  | 'diam'
  | 'memeriksa'
  | 'terbaru'
  | 'tersedia'
  | 'butuh-izin'
  | 'mengunduh'
  | 'memasang'
  | 'gagal';
export interface UpdateState {
  step: UpdateStep;
  release: Release | null;
  percent: number;
  error: string;
  checkedAt: string | null;
}

interface Saved {
  release: Release | null;
  checkedAt: string;
}
function saved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') as Saved | null;
  } catch {
    return null;
  }
}

export const updateTarget = (): UpdateTarget | null =>
  hasNativeBridge()
    ? 'android'
    : isTauri() && getPlatform() === 'windows'
      ? 'windows'
      : null;

const newer = (release: Release | null): boolean =>
  !!release && isNewer(release.version, installed);

const first = typeof localStorage === 'undefined' ? null : saved();
let state: UpdateState = {
  step: newer(first?.release ?? null) ? 'tersedia' : 'diam',
  release: first?.release ?? null,
  percent: 0,
  error: '',
  checkedAt: first?.checkedAt ?? null,
};
const listeners = new Set<() => void>();
const set = (part: Partial<UpdateState>) => {
  state = { ...state, ...part };
  listeners.forEach((listener) => listener());
};
export const updateState = (): UpdateState => state;
export const useUpdates = (): UpdateState =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, updateState);

export const updateReady = (s: UpdateState = state): boolean =>
  newer(s.release) && s.step !== 'diam' && s.step !== 'memeriksa';

async function latest(): Promise<Release | null> {
  const response = await fetch(API, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response)
    throw new Error('Tidak bisa terhubung ke GitHub. Periksa internet.');
  if (response.status === 404) return null;
  if (response.status === 403 || response.status === 429)
    throw new Error('Terlalu sering diperiksa. Coba lagi satu jam lagi.');
  if (!response.ok)
    throw new Error(`GitHub menjawab ${response.status}. Coba lagi nanti.`);
  return readRelease(await response.json());
}

/** `quiet` dipakai pemeriksaan otomatis: dilewati bila belum waktunya, dan kegagalannya tidak ditampilkan. */
export async function checkForUpdate(quiet = false): Promise<boolean> {
  if (['memeriksa', 'mengunduh', 'memasang'].includes(state.step)) return false;
  const age = state.checkedAt
    ? Date.now() - new Date(state.checkedAt).getTime()
    : Infinity;
  if (quiet && age < EVERY_MS) return newer(state.release);
  const before = state.step;
  if (!quiet) set({ step: 'memeriksa', error: '' });
  try {
    const release = await latest();
    const checkedAt = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify({ release, checkedAt }));
    set({
      step: newer(release) ? 'tersedia' : 'terbaru',
      release,
      checkedAt,
      error: '',
    });
    return newer(release);
  } catch (e) {
    if (quiet) set({ step: before });
    else set({ step: 'gagal', error: (e as Error).message });
    return false;
  }
}

const ENDINGS: Record<string, Partial<UpdateState>> = {
  selesai: { step: 'terbaru' },
  batal: { step: 'tersedia', error: 'Pemasangan dibatalkan.' },
  penuh: {
    step: 'gagal',
    error: 'Penyimpanan penuh. Hapus beberapa berkas lalu coba lagi.',
  },
  bentrok: {
    step: 'gagal',
    error:
      'Versi yang terpasang berasal dari sumber lain. Kirim semua data dulu, hapus aplikasinya, lalu pasang dari tautan unduhan.',
  },
  gagal: { step: 'gagal', error: 'Android gagal memasang pembaruan.' },
};

const progress = (percent: number) => {
  if (percent >= 100) set({ step: 'memasang', percent: 100 });
  else if (state.step === 'mengunduh') set({ percent });
};

async function installAndroid(file: { url: string; sha256: string }) {
  if (!(await callNative<boolean>('update.allowed'))) {
    set({ step: 'butuh-izin', error: '' });
    return;
  }
  (
    window as unknown as {
      __mooraUpdate?: (news: { percent?: number; status?: string }) => void;
    }
  ).__mooraUpdate = ({ percent, status }) => {
    if (status) set(ENDINGS[status] ?? ENDINGS.gagal);
    else if (percent !== undefined) progress(percent);
  };
  set({ step: 'mengunduh', percent: 0, error: '' });
  await callNative('update.install', file, 0);
  set({ step: 'memasang' });
}

async function installWindows(file: { url: string; sha256: string }) {
  const [{ invoke }, { listen }] = await Promise.all([
    import('@tauri-apps/api/core'),
    import('@tauri-apps/api/event'),
  ]);
  const stop = await listen<number>('update-progress', ({ payload }) =>
    progress(payload),
  );
  set({ step: 'mengunduh', percent: 0, error: '' });
  try {
    await invoke('install_update', file);
  } finally {
    stop();
  }
}

/** Mengunduh lalu memasang versi terbaru. Android meminta izin sekali untuk memasang dari aplikasi ini. */
export async function installUpdate(): Promise<void> {
  const target = updateTarget();
  const file = target && state.release?.files[target];
  if (!file) {
    set({
      step: 'gagal',
      error: 'Rilis ini belum punya berkas untuk perangkat ini.',
    });
    return;
  }
  const wanted = { url: file.url, sha256: file.sha256 };
  try {
    await (target === 'android'
      ? installAndroid(wanted)
      : installWindows(wanted));
  } catch (e) {
    set({
      step: 'gagal',
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

export const openInstallPermission = (): Promise<unknown> =>
  callNative('update.permission');
