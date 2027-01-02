import { useSyncExternalStore } from 'react';
import { waitForPendingWrites } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '@/lib/firebase';

/**
 * Firestore menyimpan setiap tulisan di perangkat lalu mengirimnya sendiri saat
 * koneksi kembali. Modul ini hanya memantau tulisan yang belum terkirim supaya
 * kasir tahu keadaannya dan tidak ikut menunggu jaringan.
 */
export type WriteResult = 'saved' | 'queued';
export interface SyncState {
  online: boolean;
  /** Tulisan sesi ini yang belum diterima server. */
  pending: number;
  /** Sisa tulisan dari sesi sebelumnya masih dikirim. */
  resuming: boolean;
  lastSyncedAt: string | null;
}

const WAIT_MS = 4000;
const LAST_KEY = 'moora_last_sync';
export const isOnline = () =>
  typeof navigator === 'undefined' || navigator.onLine !== false;

let state: SyncState = {
  online: isOnline(),
  pending: 0,
  resuming: false,
  lastSyncedAt: globalThis.localStorage?.getItem(LAST_KEY) ?? null,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function synced() {
  const now = new Date().toISOString();
  globalThis.localStorage?.setItem(LAST_KEY, now);
  return now;
}

export function startSyncWatch(): () => void {
  const update = () => set({ online: isOnline() });
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  let alive = true;
  const timer = setTimeout(() => {
    if (alive) set({ resuming: true });
  }, 1500);
  waitForPendingWrites(db)
    .then(() => {
      clearTimeout(timer);
      if (alive) set({ resuming: false, lastSyncedAt: synced() });
    })
    .catch(() => {
      // Akun berganti. Tulisan akun lama dikirim saat akun itu masuk lagi.
      clearTimeout(timer);
      if (alive) set({ resuming: false });
    });
  return () => {
    alive = false;
    clearTimeout(timer);
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

export const useSync = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
  );

const MESSAGES: Record<string, string> = {
  'permission-denied':
    'Akses ditolak. Akun ini tidak memiliki izin untuk menyimpan data ini.',
  'not-found': 'Data ini sudah dihapus dari perangkat lain.',
};
/** Pesan untuk kasir. Kode aslinya tetap dibawa supaya pemanggil bisa membedakan penyebabnya. */
const friendlyError = (error: unknown): Error => {
  const code = (error as { code?: string })?.code;
  if (code && MESSAGES[code])
    return Object.assign(new Error(MESSAGES[code]), { code, cause: error });
  return error instanceof Error ? error : new Error(String(error));
};

/**
 * Menunggu server sebentar saja. Setelah lewat batas, tulisan dianggap antre dan
 * penolakan yang datang belakangan diteruskan ke `onLateError`.
 */
export async function settle(
  write: Promise<unknown>,
  onLateError?: (error: Error) => void,
): Promise<WriteResult> {
  let queued = false;
  set({ pending: state.pending + 1 });
  const done = write.then(
    (): WriteResult => {
      set({ pending: state.pending - 1, lastSyncedAt: synced() });
      return 'saved';
    },
    (error): WriteResult => {
      set({ pending: state.pending - 1 });
      const readable = friendlyError(error);
      if (!queued) throw readable;
      if (onLateError) onLateError(readable);
      else
        toast.error('Satu perubahan ditolak server', {
          description: readable.message,
          duration: 15_000,
        });
      return 'queued';
    },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<WriteResult>((resolve) => {
    timer = setTimeout(
      () => {
        queued = true;
        resolve('queued');
      },
      isOnline() ? WAIT_MS : 0,
    );
  });
  try {
    return await Promise.race([done, waited]);
  } finally {
    clearTimeout(timer);
  }
}
