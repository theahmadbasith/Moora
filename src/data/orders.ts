import {
  doc,
  getDocFromServer,
  increment,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type SetOptions,
  type Transaction,
  type UpdateData,
} from 'firebase/firestore';
import { jakartaDate } from '@/domain/dates';
import { outletProductId } from '@/domain/menu';
import { SELF_ORDER } from '@/domain/kitchen';
import { stockDeltas, type StockLine } from '@/domain/order';
import { isOnline, settle, type WriteResult } from './sync';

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

const lines = (order?: OrderDoc): StockLine[] =>
  !order || order.status === 'batal'
    ? []
    : order.items.map((i) => ({
        productId: i.product_id,
        quantity: i.quantity,
        trackStock: i.track_stock,
      }));

const paid = (order?: OrderDoc) =>
  order?.status === 'lunas' ? order : undefined;

export interface SaveOrderInput {
  order: Omit<OrderDoc, 'revision' | 'business_date'> & {
    business_date?: string;
  };
  /** Versi terakhir yang tersimpan. Wajib saat mengubah pesanan yang sudah ada. */
  previous?: OrderDoc;
  /** false selama outlet masih memakai stok global lama. */
  usesOutletStock: boolean;
  /** Periksa stok di server sebelum menyimpan, supaya dua perangkat tidak menjual barang terakhir yang sama. */
  guardStock?: boolean;
}

/** Ditolak sebelum tersimpan karena stoknya lebih dulu diambil pesanan lain. */
export class StockError extends Error {}

/** Bagian yang sama dari batch dan transaksi Firestore. */
interface Writer {
  set(ref: DocumentReference, data: object, options?: SetOptions): unknown;
  update(ref: DocumentReference, data: UpdateData<DocumentData>): unknown;
}
const stockRef = (
  db: Firestore,
  { order, usesOutletStock }: SaveOrderInput,
  productId: unknown,
) =>
  usesOutletStock
    ? doc(
        db,
        'outlet_products',
        outletProductId(String(order.outlet_id), String(productId)),
      )
    : doc(db, 'products', String(productId));

/**
 * Pesanan, stok, dan ringkasan harian ditulis dalam satu batch: semua masuk atau
 * semua gagal. `revision` membuat pengiriman ulang ditolak oleh aturan database,
 * sehingga satu pesanan tidak pernah memotong stok dua kali.
 */
function writeOrder(
  batch: Writer,
  db: Firestore,
  input: SaveOrderInput,
): OrderDoc {
  const { order, previous } = input;
  const next = {
    ...order,
    revision: (previous?.revision ?? 0) + 1,
    business_date:
      previous?.business_date ?? order.business_date ?? jakartaDate(),
  } as OrderDoc;
  batch.set(doc(db, 'transactions', next.id), {
    ...next,
    updated_at: serverTimestamp(),
  });

  for (const [productId, delta] of stockDeltas(lines(previous), lines(next))) {
    batch.update(stockRef(db, input, productId), { stock: increment(delta) });
  }

  const before = paid(previous);
  const after = paid(next);
  const voided =
    next.status === 'batal' && previous?.status !== 'batal' ? 1 : 0;
  const change = {
    total: (after?.total ?? 0) - (before?.total ?? 0),
    profit: (after?.profit ?? 0) - (before?.profit ?? 0),
    count: (after ? 1 : 0) - (before ? 1 : 0),
  };
  // Perubahan tahap dapur tidak menyentuh ringkasan, karena akun dapur tidak berhak menulisnya.
  if (change.total || change.profit || change.count || voided) {
    batch.set(
      doc(db, 'daily_stats', `${next.outlet_id}_${next.business_date}`),
      {
        outlet_id: next.outlet_id,
        date: next.business_date,
        total: increment(change.total),
        profit: increment(change.profit),
        count: increment(change.count),
        void_count: increment(voided),
      },
      { merge: true },
    );
  }
  // Pelanggan self order membaca status dari dokumen ini, bukan dari transaksi yang memuat HPP dan laba.
  if (next.source === SELF_ORDER) {
    batch.set(doc(db, 'self_order_status', next.id), {
      outlet_id: next.outlet_id,
      status: next.status,
      kitchen_status: next.kitchen_status ?? null,
      updated_at: serverTimestamp(),
    });
  }
  return next;
}

export function buildOrderBatch(db: Firestore, input: SaveOrderInput) {
  const batch = writeBatch(db);
  const next = writeOrder(batch, db, input);
  return { batch, next };
}

const GUARD_WAIT_MS = 4_000;
/** Server menjawab tetapi sedang ramai. Ditunggu lebih lama, karena melewatinya berarti stok bisa terjual dua kali. */
const BUSY_WAIT_MS = 15_000;
const BUSY =
  'Menu ini sedang dipesan banyak pelanggan sekaligus. Coba simpan lagi.';
/**
 * Menyimpan hanya bila stok di server masih cukup. Mengembalikan false bila server tidak menjawab, dan
 * pesanannya disimpan dengan cara biasa supaya kasir tidak pernah menunggu jaringan.
 */
async function saveWithStock(
  db: Firestore,
  input: SaveOrderInput,
): Promise<boolean> {
  const before = lines(input.previous);
  const taken = [...stockDeltas(before, lines(input.order as OrderDoc))].filter(
    ([, delta]) => delta < 0,
  );
  if (!taken.length) return false;
  let [late, reached] = [false, false];
  const check = async (tx: Transaction) => {
    const stocks = await Promise.all(
      taken.map(([id]) => tx.get(stockRef(db, input, id))),
    );
    reached = true;
    stocks.forEach((snap, i) => {
      const [id, delta] = taken[i];
      const left = Math.max(0, Number(snap.get('stock')) || 0);
      if (left >= -delta) return;
      const name = (input.order as OrderDoc).items.find(
        (l) => String(l.product_id) === String(id),
      );
      throw new StockError(
        `Stok ${name?.product_name ?? 'menu'} tinggal ${left}, baru saja dipesan pelanggan lain.`,
      );
    });
    if (late) throw new Error('Sudah disimpan dengan cara biasa.');
    writeOrder(tx, db, input);
  };
  const work = runTransaction(db, check, { maxAttempts: 10 }).then(
    () => true,
    (error) => {
      if (error instanceof StockError) throw error;
      if (['aborted', 'failed-precondition'].includes(error?.code))
        throw new StockError(BUSY);
      return false;
    },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<boolean>((done) => {
    const giveUp = () => {
      late = true;
      done(false);
    };
    timer = setTimeout(() => {
      if (reached) timer = setTimeout(giveUp, BUSY_WAIT_MS - GUARD_WAIT_MS);
      else giveUp();
    }, GUARD_WAIT_MS);
  });
  // Jawaban yang datang setelah batas waktu sudah tidak dipakai.
  work.catch(() => undefined);
  return Promise.race([work, waited]).finally(() => clearTimeout(timer));
}

const contents = (order: Pick<OrderDoc, 'items'>) =>
  order.items.map((i) => `${i.product_id}x${i.quantity}`).join();

/** Pesanan yang ternyata sudah tercatat lewat percobaan pertama bukan kegagalan. */
async function alreadySaved(db: Firestore, order: OrderDoc): Promise<boolean> {
  try {
    const saved = (
      await getDocFromServer(doc(db, 'transactions', order.id))
    ).data();
    return (
      saved?.revision === order.revision &&
      saved.total === order.total &&
      saved.status === order.status &&
      contents(saved as OrderDoc) === contents(order)
    );
  } catch {
    return false;
  }
}

/** Tanpa koneksi pesanan tetap tersimpan di perangkat, jadi kasir tidak menunggu server. */
export async function saveOrder(
  db: Firestore,
  input: SaveOrderInput,
  onRejected: (order: OrderDoc, error: unknown) => void,
): Promise<{ order: OrderDoc; result: WriteResult }> {
  const { batch, next } = buildOrderBatch(db, input);
  const guarded = !!input.guardStock && isOnline();
  if (guarded && (await saveWithStock(db, input)))
    return { order: next, result: 'saved' };
  const sent = batch.commit().catch(async (error) => {
    if (!guarded || !(await alreadySaved(db, next))) throw error;
  });
  return {
    order: next,
    result: await settle(sent, (error) => onRejected(next, error)),
  };
}

export function voidOrder(
  db: Firestore,
  previous: OrderDoc,
  meta: { reason: string; by: string; usesOutletStock: boolean },
  onRejected: (order: OrderDoc, error: unknown) => void,
) {
  const reason = meta.reason.trim();
  if (!reason) throw new Error('Alasan pembatalan wajib diisi.');
  return saveOrder(
    db,
    {
      order: {
        ...previous,
        status: 'batal',
        void_reason: reason,
        voided_by: meta.by,
        voided_at: new Date().toISOString(),
      },
      previous,
      usesOutletStock: meta.usesOutletStock,
    },
    onRejected,
  );
}
