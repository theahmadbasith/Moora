import type { OrderDoc } from './orders';

/** Batas pesanan yang diminta satu layar. */
export interface OrderScope {
  /** Null berarti semua outlet. */
  outletId: string | null;
  /** Waktu ISO terlama. */
  since: string;
  /** Termasuk bill lama yang dilunasi atau dibatalkan sejak `since`. */
  closedToo: boolean;
}

/** Semua pesanan yang diminta `wanted` pasti ada di dalam `open`. */
export const covers = (open: OrderScope, wanted: OrderScope): boolean =>
  (open.outletId === null || open.outletId === wanted.outletId) &&
  open.since <= wanted.since &&
  (open.closedToo || !wanted.closedToo);

/** Aturannya sama dengan permintaan ke Firestore di use-orders.ts. */
export const inScope = (order: OrderDoc, scope: OrderScope): boolean =>
  (scope.outletId === null || order.outlet_id === scope.outletId) &&
  (String(order.date) >= scope.since ||
    order.status === 'belum lunas' ||
    (scope.closedToo &&
      (String(order.closed_at ?? '') >= scope.since ||
        String(order.voided_at ?? '') >= scope.since)));
