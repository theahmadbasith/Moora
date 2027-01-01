import { useMemo } from 'react';
import { doc, increment, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { toDb, useDbQuery, type Outlet, type Product } from '@/hooks/db-hooks';
import { outletProductId, type OutletProduct } from '@/domain/menu';
import { useAllOutletProducts } from './outlet-menu';
import { useOutletScope } from './scope';

/** Tempat stok disimpan. Catatan lama tanpa penanda selalu memakai stok katalog. */
type StockPlace = 'outlet' | 'catalog';
interface Movement { id: string; productId: string | number; outletId?: string | number | null; quantity: number; stockPlace?: StockPlace }
type Kind = 'in' | 'out';

const TABLE = { in: 'stock_ins', out: 'stock_outs' } as const;

/** Offline: tulisan sudah aman di perangkat, jadi UI tidak menunggu server. */
async function commit(batch: WriteBatch) {
  const done = batch.commit();
  done.catch(e => console.error('[stok] ditolak server:', e?.message));
  await (navigator.onLine ? done : Promise.resolve());
}

function shift(batch: WriteBatch, m: Movement, delta: number, extra: Record<string, unknown> = {}) {
  const product = doc(db, 'products', String(m.productId));
  if (m.stockPlace === 'outlet') {
    batch.update(doc(db, 'outlet_products', outletProductId(m.outletId!, m.productId)), { stock: increment(delta) });
    if (Object.keys(extra).length) batch.update(product, toDb(extra));
  } else {
    batch.update(product, { stock: increment(delta), ...toDb(extra) });
  }
}

export async function recordStock(kind: Kind, record: Record<string, unknown> & Omit<Movement, 'id'>, hpp?: { old: number; next: number }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, TABLE[kind], id), toDb({ ...record, id, date: now }));
  shift(batch, { ...record, id }, kind === 'in' ? record.quantity : -record.quantity, hpp ? { hpp: hpp.next, updatedAt: now } : {});
  if (hpp && hpp.old !== hpp.next) {
    const historyId = crypto.randomUUID();
    batch.set(doc(db, 'hpp_history', historyId), toDb({ id: historyId, productId: record.productId, oldHpp: hpp.old, newHpp: hpp.next, source: 'stock_in', date: now }));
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

/** Menjual produk baru di outlet yang sudah punya menu sendiri. */
export async function sellAtOutlets(productId: string, outletIds: string[], stock: number) {
  if (!outletIds.length) return;
  const batch = writeBatch(db);
  for (const outletId of outletIds) {
    const id = outletProductId(outletId, productId);
    batch.set(doc(db, 'outlet_products', id), toDb({ id, outletId, productId, isActive: true, price: null, stock, minStock: 0 }));
  }
  await commit(batch);
}

export function stockView(products: Product[], rows: OutletProduct[], outletId?: string) {
  const byProduct = new Map<string, number>();
  const ownMenu = new Set(rows.map(r => String(r.outletId)));
  for (const r of rows) {
    if (outletId && String(r.outletId) !== outletId) continue;
    byProduct.set(String(r.productId), (byProduct.get(String(r.productId)) ?? 0) + r.stock);
  }
  const place: StockPlace = outletId && ownMenu.has(outletId) ? 'outlet' : 'catalog';
  const list = place === 'outlet'
    ? products.filter(p => byProduct.has(String(p.id))).map(p => ({ ...p, stock: byProduct.get(String(p.id))! }))
    : outletId ? products : products.map(p => (byProduct.has(String(p.id)) ? { ...p, stock: byProduct.get(String(p.id))! } : p));
  return { place, products: list };
}

/** Produk dengan stok sebenarnya: satu outlet, atau jumlah semua outlet bila outlet kosong. */
export function useStock(outletId?: string) {
  const products = useDbQuery<Product>('products');
  const outlets = useDbQuery<Outlet>('outlets');
  const rows = useAllOutletProducts();
  const scope = useOutletScope();
  const at = outletId || scope || undefined;
  const view = useMemo(() => stockView(products ?? [], rows, at), [products, rows, at]);
  return { ...view, outlets, rows };
}

