import {
doc, increment, serverTimestamp, writeBatch, type Firestore,
} from 'firebase/firestore';
import { jakartaDate } from '@/domain/dates';
import { outletProductId } from '@/domain/menu';
import { SELF_ORDER } from '@/domain/kitchen';
import { stockDeltas, type StockLine } from '@/domain/order';

type OrderStatus = 'belum lunas' | 'lunas' | 'batal';

/** Baris pesanan yang disimpan di dalam dokumen transaksi (snake_case). */
export interface OrderItem {
  product_id: string;
  product_name: string;
  quantity: number;
  price: number;
  hpp: number;
  subtotal: number;
  discount_type: string | null;
  discount_value: number;
  discount_amount: number;
  selected_variants: unknown[];
  notes: string | null;
  track_stock: boolean;
}

export interface OrderDoc {
  id: string;
  outlet_id: string;
  status: OrderStatus;
  /** Tanggal bisnis WIB saat pesanan dibuat. */
  business_date: string;
  revision: number;
  total: number;
  profit: number;
  items: OrderItem[];
  [field: string]: unknown;
}

export type CommitResult = 'saved' | 'queued';

const lines = (order?: OrderDoc): StockLine[] =>
  !order || order.status === 'batal'
    ? []
    : order.items.map(i => ({ productId: i.product_id, quantity: i.quantity, trackStock: i.track_stock }));

const paid = (order?: OrderDoc) => (order?.status === 'lunas' ? order : undefined);

export interface SaveOrderInput {
  order: Omit<OrderDoc, 'revision' | 'business_date'> & { business_date?: string };
  /** Versi terakhir yang tersimpan. Wajib saat mengubah pesanan yang sudah ada. */
  previous?: OrderDoc;
  /** false selama outlet masih memakai stok global lama. */
  usesOutletStock: boolean;
}

/**
 * Pesanan, stok, dan ringkasan harian ditulis dalam satu batch: semua masuk atau
 * semua gagal. `revision` membuat pengiriman ulang ditolak oleh aturan database,
 * sehingga satu pesanan tidak pernah memotong stok dua kali.
 */
export function buildOrderBatch(db: Firestore, { order, previous, usesOutletStock }: SaveOrderInput) {
  const next = {
    ...order,
    revision: (previous?.revision ?? 0) + 1,
    business_date: previous?.business_date ?? order.business_date ?? jakartaDate(),
  } as OrderDoc;
  const batch = writeBatch(db);
  batch.set(doc(db, 'transactions', next.id), { ...next, updated_at: serverTimestamp() });

  for (const [productId, delta] of stockDeltas(lines(previous), lines(next))) {
    const ref = usesOutletStock
      ? doc(db, 'outlet_products', outletProductId(next.outlet_id, productId))
      : doc(db, 'products', productId);
    batch.update(ref, { stock: increment(delta) });
  }

  const before = paid(previous);
  const after = paid(next);
  const voided = next.status === 'batal' && previous?.status !== 'batal' ? 1 : 0;
  const change = {
    total: (after?.total ?? 0) - (before?.total ?? 0),
    profit: (after?.profit ?? 0) - (before?.profit ?? 0),
    count: (after ? 1 : 0) - (before ? 1 : 0),
  };
  // Perubahan tahap dapur tidak menyentuh ringkasan, karena akun dapur tidak berhak menulisnya.
  if (change.total || change.profit || change.count || voided) {
    batch.set(doc(db, 'daily_stats', `${next.outlet_id}_${next.business_date}`), {
      outlet_id: next.outlet_id,
      date: next.business_date,
      total: increment(change.total),
      profit: increment(change.profit),
      count: increment(change.count),
      void_count: increment(voided),
    }, { merge: true });
  }
  // Pelanggan self order membaca status dari dokumen ini, bukan dari transaksi yang memuat HPP dan laba.
  if (next.source === SELF_ORDER) {
    batch.set(doc(db, 'self_order_status', next.id), {
      outlet_id: next.outlet_id, status: next.status, kitchen_status: next.kitchen_status ?? null, updated_at: serverTimestamp(),
    });
  }
  return { batch, next };
}

const QUEUED_AFTER_MS = 4000;

/**
 * Tanpa koneksi, Firestore menyimpan batch di perangkat dan mengirimnya nanti,
 * tetapi promise-nya baru selesai saat terkirim. Kasir tidak boleh ikut menunggu.
 */
export async function saveOrder(
  db: Firestore,
  input: SaveOrderInput,
  onRejected: (order: OrderDoc, error: unknown) => void,
): Promise<{ order: OrderDoc; result: CommitResult }> {
  const { batch, next } = buildOrderBatch(db, input);
  let queued = false;
  const commit = batch.commit().then(
    (): CommitResult => 'saved',
    (error): CommitResult => {
      // Sudah dilaporkan tersimpan ke kasir, jadi penolakan harus dicatat, bukan dibuang.
      if (queued) { onRejected(next, error); return 'queued'; }
      throw error;
    },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const waited = new Promise<CommitResult>(resolve => {
    timer = setTimeout(() => { queued = true; resolve('queued'); }, offline ? 0 : QUEUED_AFTER_MS);
  });
  try {
    return { order: next, result: await Promise.race([commit, waited]) };
  } finally {
    clearTimeout(timer);
  }
}

export function voidOrder(
  db: Firestore,
  previous: OrderDoc,
  meta: { reason: string; by: string; usesOutletStock: boolean },
  onRejected: (order: OrderDoc, error: unknown) => void,
) {
  const reason = meta.reason.trim();
  if (!reason) throw new Error('Alasan pembatalan wajib diisi.');
  return saveOrder(db, {
    order: { ...previous, status: 'batal', void_reason: reason, voided_by: meta.by, voided_at: new Date().toISOString() },
    previous,
    usesOutletStock: meta.usesOutletStock,
  }, onRejected);
}
