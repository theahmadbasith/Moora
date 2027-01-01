import {
  collection,
  onSnapshot,
  query,
  where,
  type Query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

/** Satu langganan per koleksi, dipakai bersama semua layar. Isinya tersedia tanpa internet. */
interface Live {
  rows: Record<string, any>[];
  raw: Map<string, any>;
  ready: boolean;
  listeners: Set<() => void>;
  stop: () => void;
  idle?: ReturnType<typeof setTimeout>;
}
const KEEP_MS = 5 * 60_000;
const open = new Map<string, Live>();
const EMPTY: Record<string, any>[] = [];

export const liveKey = (table: string, outletId?: string | null) =>
  `${table}|${outletId ?? ''}`;

export function watch(
  table: string,
  outletId: string | null,
  map: (row: any) => any,
  listener: () => void,
): () => void {
  const key = liveKey(table, outletId);
  let live = open.get(key);
  if (!live) {
    const created: Live = {
      rows: EMPTY,
      raw: new Map(),
      ready: false,
      listeners: new Set(),
      stop: () => {},
    };
    const source: Query = outletId
      ? query(collection(db, table), where('outlet_id', '==', outletId))
      : collection(db, table);
    created.stop = onSnapshot(
      source,
      (snap) => {
        created.raw = new Map(
          snap.docs.map((d) => [
            d.id,
            d.data({ serverTimestamps: 'estimate' }),
          ]),
        );
        created.rows = [...created.raw].map(([id, data]) =>
          map({ ...data, id }),
        );
        created.ready = true;
        created.listeners.forEach((l) => l());
      },
      (error) => {
        console.error(`[data] ${table}:`, error.message);
        // Langganan yang gagal tidak pernah pulih sendiri, jadi dibuka ulang oleh pemakai berikutnya.
        open.delete(key);
        created.ready = true;
        created.listeners.forEach((l) => l());
      },
    );
    open.set(key, created);
    live = created;
  }
  const entry = live;
  clearTimeout(entry.idle);
  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
    if (entry.listeners.size) return;
    entry.idle = setTimeout(() => {
      entry.stop();
      if (open.get(key) === entry) open.delete(key);
    }, KEEP_MS);
  };
}

export const liveRows = (key: string) => open.get(key)?.rows ?? EMPTY;
export const liveReady = (key: string) => open.get(key)?.ready ?? false;

/** Dokumen terakhir yang diketahui perangkat ini, dari langganan mana pun yang sedang terbuka. */
export function liveDoc(table: string, id: string): any | undefined {
  for (const [key, live] of open)
    if (key.startsWith(`${table}|`) && live.raw.has(id))
      return live.raw.get(id);
  return undefined;
}

/** Saat akun keluar, langganan akun lama ditutup. */
export function closeLive() {
  for (const live of open.values()) {
    clearTimeout(live.idle);
    live.stop();
  }
  open.clear();
}
