import { useMemo } from 'react';
import {
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  increment,
  setDoc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { toDb, useDbQuery, type Outlet, type Product } from '@/hooks/db-hooks';
import { lineGap, type OpnameCount, type OpnameLine } from '@/domain/opname';
import { outletProductId, type OutletProduct } from '@/domain/menu';
import { useAllOutletProducts } from './outlet-menu';
import { useOutletScope } from './scope';
import { settle } from './sync';

/** Tempat stok disimpan. Catatan lama tanpa penanda selalu memakai stok katalog. */
type StockPlace = 'outlet' | 'catalog';
interface Movement {
  id: string;
  productId: string | number;
  outletId?: string | number | null;
  quantity: number;
  stockPlace?: StockPlace;
}
type Kind = 'in' | 'out';

const TABLE = { in: 'stock_ins', out: 'stock_outs' } as const;

const commit = (batch: WriteBatch) => settle(batch.commit());

function shift(
  batch: WriteBatch,
  m: Movement,
  delta: number,
  extra: Record<string, unknown> = {},
) {
  const product = doc(db, 'products', String(m.productId));
  if (m.stockPlace === 'outlet') {
    batch.update(
      doc(db, 'outlet_products', outletProductId(m.outletId!, m.productId)),
      { stock: increment(delta) },
    );
    if (Object.keys(extra).length) batch.update(product, toDb(extra));
  } else {
    batch.update(product, { stock: increment(delta), ...toDb(extra) });
  }
}

export type StockEntry = Record<string, unknown> &
  Omit<Movement, 'id'> & { hpp?: { old: number; next: number } };

/** Satu nota bisa berisi banyak barang. Semuanya tersimpan bersama atau tidak sama sekali. */
export async function recordStock(kind: Kind, entries: StockEntry[]) {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  for (const { hpp, ...record } of entries) {
    const id = crypto.randomUUID();
    batch.set(doc(db, TABLE[kind], id), toDb({ ...record, id, date: now }));
    const priced = hpp && hpp.old !== hpp.next;
    shift(
      batch,
      { ...record, id },
      kind === 'in' ? record.quantity : -record.quantity,
      priced ? { hpp: hpp.next, updatedAt: now } : {},
    );
    if (priced) {
      const historyId = crypto.randomUUID();
      batch.set(
        doc(db, 'hpp_history', historyId),
        toDb({
          id: historyId,
          productId: record.productId,
          oldHpp: hpp.old,
          newHpp: hpp.next,
          source: 'stock_in',
          date: now,
        }),
      );
    }
  }
  await commit(batch);
}

/** Menghapus catatan sekaligus membalik perubahan stoknya. */
export async function removeStock(kind: Kind, record: Movement) {
  const batch = writeBatch(db);
  batch.delete(doc(db, TABLE[kind], String(record.id)));
  shift(batch, record, kind === 'in' ? -record.quantity : record.quantity);
  await commit(batch);
}

export interface Opname {
  id: string;
  outletId: string;
  outletName: string;
  status: 'draft' | 'final';
  startedAt: string;
  startedBy: string;
  closedAt?: string;
  closedBy?: string;
  notes?: string;
  stockPlace?: StockPlace;
  counts?: Record<string, OpnameCount>;
  lines?: OpnameLine[];
}

export async function startOpname(
  outlet: { id: string; name: string },
  by: string,
): Promise<string> {
  const id = crypto.randomUUID();
  await settle(
    setDoc(
      doc(db, 'stock_opnames', id),
      toDb({
        id,
        outletId: outlet.id,
        outletName: outlet.name,
        status: 'draft',
        startedAt: new Date().toISOString(),
        startedBy: by,
        counts: {},
      }),
    ),
  );
  return id;
}
/** Tiap barang disimpan sendiri supaya dua orang bisa menghitung opname yang sama bersamaan. */
export const saveCount = (
  id: string,
  productId: string,
  count: OpnameCount | null,
) =>
  settle(
    updateDoc(
      doc(db, 'stock_opnames', id),
      new FieldPath('counts', productId),
      count ? toDb(count) : deleteField(),
    ),
  );
export const dropOpname = (id: string) =>
  settle(deleteDoc(doc(db, 'stock_opnames', id)));

/** Batas tulisan Firestore dalam satu kelompok adalah 500, termasuk dokumen opname-nya. */
const MAX_GAPS = 490;
export async function finishOpname(
  opname: Pick<Opname, 'id' | 'outletId'>,
  lines: OpnameLine[],
  place: StockPlace,
  by: string,
  notes: string,
) {
  const counted = lines.filter((l) => l.counted !== null);
  const gaps = counted.filter((l) => lineGap(l) !== 0);
  if (!counted.length) throw new Error('Belum ada barang yang dihitung.');
  if (gaps.length > MAX_GAPS)
    throw new Error(
      `Terlalu banyak selisih dalam satu opname. Batasnya ${MAX_GAPS} barang, jadi bagi per kategori.`,
    );
  const batch = writeBatch(db);
  batch.update(
    doc(db, 'stock_opnames', opname.id),
    toDb({
      status: 'final',
      closedAt: new Date().toISOString(),
      closedBy: by,
      notes,
      lines: counted,
      stockPlace: place,
    }),
  );
  for (const l of gaps)
    shift(
      batch,
      {
        id: opname.id,
        productId: l.productId,
        outletId: opname.outletId,
        quantity: 0,
        stockPlace: place,
      },
      lineGap(l),
    );
  await commit(batch);
}

/** Menjual produk baru di outlet yang sudah punya menu sendiri. */
export async function sellAtOutlets(
  productId: string,
  outletIds: string[],
  stock: number,
) {
  if (!outletIds.length) return;
  const batch = writeBatch(db);
  for (const outletId of outletIds) {
    const id = outletProductId(outletId, productId);
    batch.set(
      doc(db, 'outlet_products', id),
      toDb({
        id,
        outletId,
        productId,
        isActive: true,
        price: null,
        stock,
        minStock: 0,
      }),
    );
  }
  await commit(batch);
}

export function stockView(
  products: Product[],
  rows: OutletProduct[],
  outletId?: string,
) {
  const byProduct = new Map<string, number>();
  const ownMenu = new Set(rows.map((r) => String(r.outletId)));
  for (const r of rows) {
    if (outletId && String(r.outletId) !== outletId) continue;
    byProduct.set(
      String(r.productId),
      (byProduct.get(String(r.productId)) ?? 0) + r.stock,
    );
  }
  const place: StockPlace =
    outletId && ownMenu.has(outletId) ? 'outlet' : 'catalog';
  const list =
    place === 'outlet'
      ? products
          .filter((p) => byProduct.has(String(p.id)))
          .map((p) => ({ ...p, stock: byProduct.get(String(p.id))! }))
      : outletId
        ? products
        : products.map((p) =>
            byProduct.has(String(p.id))
              ? { ...p, stock: byProduct.get(String(p.id))! }
              : p,
          );
  return { place, products: list };
}

/** Produk dengan stok sebenarnya: satu outlet, atau jumlah semua outlet bila outlet kosong. */
export function useStock(outletId?: string) {
  const products = useDbQuery<Product>('products');
  const outlets = useDbQuery<Outlet>('outlets');
  const rows = useAllOutletProducts();
  const scope = useOutletScope();
  const at = outletId || scope || undefined;
  const view = useMemo(
    () => stockView(products ?? [], rows, at),
    [products, rows, at],
  );
  return { ...view, outlets, rows };
}
