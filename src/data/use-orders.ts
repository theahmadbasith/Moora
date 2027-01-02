import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  type Query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  fromDb,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import type { Range } from '@/domain/report';
import { useOutletScope } from './scope';
import { useArchive } from './use-archive';
import { covers, inScope, type OrderScope } from './order-scope';
import type { OrderDoc } from './orders';

/** Dokumen asli per pesanan, dipakai saat pesanan diubah. */
export const rawOrders = new Map<string, OrderDoc>();

interface Shared {
  scope: OrderScope;
  rows: Map<string, OrderDoc>[];
  ready: boolean[];
  listeners: Set<() => void>;
  stop: () => void;
}
const shared = new Map<string, Shared>();

/** Langganan yang sudah terbuka dan isinya mencakup permintaan baru, supaya pesanan yang sama tidak dibaca dua kali. */
function covering(scope: OrderScope): Shared | undefined {
  for (const entry of shared.values())
    if (covers(entry.scope, scope)) return entry;
  return undefined;
}

function subscribe(
  key: string,
  scope: OrderScope,
  queries: Query[],
  listener: () => void,
): () => void {
  let entry = shared.get(key) ?? covering(scope);
  if (!entry) {
    const created: Shared = {
      scope,
      rows: queries.map(() => new Map()),
      ready: queries.map(() => false),
      listeners: new Set(),
      stop: () => {},
    };
    const stops = queries.map((q, i) =>
      onSnapshot(
        q,
        (snap) => {
          const rows = new Map<string, OrderDoc>();
          snap.forEach((d) => {
            const row = {
              ...d.data({ serverTimestamps: 'estimate' }),
              id: d.id,
            } as OrderDoc;
            rows.set(d.id, row);
            rawOrders.set(d.id, row);
          });
          created.rows[i] = rows;
          created.ready[i] = true;
          created.listeners.forEach((l) => l());
        },
        (error) => {
          console.error('[orders] langganan gagal:', error.message);
          created.ready[i] = true;
          created.listeners.forEach((l) => l());
        },
      ),
    );
    created.stop = () => stops.forEach((s) => s());
    shared.set(key, created);
    entry = created;
  }
  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
    // Ditunda sebentar agar pindah halaman tidak membaca ulang semuanya.
    setTimeout(() => {
      if (entry.listeners.size) return;
      for (const [name, open] of shared)
        if (open === entry) {
          entry.stop();
          shared.delete(name);
        }
    }, 30_000);
  };
}

/**
 * Pesanan sejak `since`, ditambah semua bill yang belum lunas. Dibatasi per outlet
 * dan waktu supaya biaya baca tidak tumbuh bersama riwayat transaksi.
 */
export function useOrders(options: {
  since: Date;
  outletId?: string | null;
  /** Tambah bill lama yang dilunasi atau dibatalkan sejak `since`, untuk menghitung uang shift. */
  closedToo?: boolean;
  /** Sertakan penjualan dari aplikasi kasir sebelumnya untuk periode ini. */
  archive?: Range;
}) {
  const scope = useOutletScope();
  const outletId = scope ?? options.outletId ?? null;
  const since = options.since.toISOString();
  const closedToo = !!options.closedToo;
  const scopeOf = useMemo<OrderScope>(
    () => ({ outletId, since, closedToo }),
    [outletId, since, closedToo],
  );
  const key = `${outletId ?? '*'}|${since}|${options.closedToo ? 'lunas' : ''}`;
  const [, tick] = useState(0);

  useEffect(() => {
    const col = collection(db, 'transactions');
    const scoped = outletId ? [where('outlet_id', '==', outletId)] : [];
    return subscribe(
      key,
      scopeOf,
      [
        query(col, ...scoped, where('date', '>=', since)),
        query(col, ...scoped, where('status', '==', 'belum lunas')),
        ...(options.closedToo
          ? [
              query(col, ...scoped, where('closed_at', '>=', since)),
              query(col, ...scoped, where('voided_at', '>=', since)),
            ]
          : []),
      ],
      () => tick((n) => n + 1),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [key]);

  const old = useArchive(options.archive, outletId);
  const entry = shared.get(key) ?? covering(scopeOf);
  const [recent, open, closed, voided] = entry?.rows ?? [];
  const orders = useMemo(() => {
    const merged = new Map<string, OrderDoc>([
      ...(open ?? []),
      ...(closed ?? []),
      ...(voided ?? []),
      ...(recent ?? []),
    ]);
    return [...merged.values()]
      .filter((row) => inScope(row, scopeOf))
      .map((r) => fromDb(r) as Transaction & { items?: any[] })
      .concat(old.rows)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [recent, open, closed, voided, scopeOf, old.rows]);
  return {
    orders,
    loading: !entry || entry.ready.some((r) => !r) || old.loading,
  };
}

// ── Baris pesanan ────────────────────────────────────────────────────────

const legacyItems = new Map<string, any[]>();

/** Pesanan lama dan pesanan web menyimpan barisnya di koleksi terpisah. */
export async function fetchLegacyItems(
  orderIds: string[],
): Promise<Map<string, any[]>> {
  const missing = orderIds.filter((id) => !legacyItems.has(id));
  const chunks = Array.from(
    { length: Math.ceil(missing.length / 30) },
    (_, i) => missing.slice(i * 30, i * 30 + 30),
  );
  await Promise.all(
    chunks.map(async (ids) => {
      const snap = await getDocs(
        query(
          collection(db, 'transaction_items'),
          where('transaction_id', 'in', ids),
        ),
      );
      const found = new Map(ids.map((id) => [id, [] as any[]]));
      snap.forEach((d) =>
        found
          .get(String(d.data().transaction_id))
          ?.push({ ...d.data(), id: d.id }),
      );
      // Baris pesanan web bisa datang sesaat setelah pesanannya, jadi hasil kosong tidak disimpan.
      found.forEach((rows, id) => {
        if (rows.length) legacyItems.set(id, rows);
      });
    }),
  );
  return new Map(orderIds.map((id) => [id, legacyItems.get(id) ?? []]));
}

export function useOrderItems(
  orders: (Transaction & { items?: any[] })[],
): TransactionItemRecord[] {
  const legacyIds = useMemo(
    () =>
      orders.filter((o) => !Array.isArray(o.items)).map((o) => String(o.id)),
    [orders],
  );
  const legacyKey = legacyIds.join(',');
  const [legacy, setLegacy] = useState<Map<string, any[]>>(new Map());

  useEffect(() => {
    if (!legacyIds.length) return;
    let alive = true;
    fetchLegacyItems(legacyIds)
      .then((m) => {
        if (alive) setLegacy(m);
      })
      .catch((e) => console.error('[orders] baris lama:', e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [legacyKey]);

  return useMemo(
    () =>
      orders.flatMap((o) => {
        const rows = Array.isArray(o.items)
          ? o.items
          : (legacy.get(String(o.id)) ?? []).map(fromDb);
        return rows.map((r: any, i: number) => ({
          ...r,
          id: r.id ?? `${o.id}-${i}`,
          transactionId: o.id,
        })) as TransactionItemRecord[];
      }),
    [orders, legacy],
  );
}
