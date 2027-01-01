import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  fromDb,
  useDbQuery,
  type Outlet,
  type Product,
} from '@/hooks/db-hooks';
import { useOutletScope } from './scope';
import { resolveMenu, type OutletProduct } from '@/domain/menu';

const NONE: OutletProduct[] = [];

export function useOutletProducts(outletId?: string | null) {
  const [state, setState] = useState<{
    outletId?: string | null;
    rows: OutletProduct[];
  }>({ rows: NONE });
  useEffect(() => {
    if (!outletId) return;
    return onSnapshot(
      query(
        collection(db, 'outlet_products'),
        where('outlet_id', '==', outletId),
      ),
      (snap) => {
        setState({
          outletId,
          rows: snap.docs.map((d) => ({
            ...(fromDb(d.data()) as OutletProduct),
            id: d.id,
          })),
        });
      },
      (e) => console.error('[menu] langganan gagal:', e.message),
    );
  }, [outletId]);
  // Jangan pernah menampilkan menu outlet sebelumnya saat outlet baru dimuat.
  const loaded = state.outletId === outletId;
  return {
    settings: loaded ? state.rows : NONE,
    loading: !!outletId && !loaded,
  };
}

export function useOutletMenu(outlet?: Outlet | null) {
  const products = useDbQuery<Product>('products');
  const outletId = outlet?.id ? String(outlet.id) : null;
  const { settings, loading } = useOutletProducts(outletId);
  const menu = useMemo(
    () =>
      outletId && !loading
        ? (resolveMenu(
            products as any[],
            settings,
            outletId,
            outlet?.brandId,
          ) as Product[])
        : [],
    [products, settings, outletId, outlet?.brandId, loading],
  );
  return { menu, loading, usesOutletStock: settings.length > 0 };
}

/** Stok semua outlet; untuk kasir hanya outlet yang dibuka. */
export function useAllOutletProducts(): OutletProduct[] {
  const [rows, setRows] = useState<OutletProduct[]>(NONE);
  const scope = useOutletScope();
  useEffect(
    () =>
      onSnapshot(
        scope
          ? query(
              collection(db, 'outlet_products'),
              where('outlet_id', '==', scope),
            )
          : collection(db, 'outlet_products'),
        (snap) => {
          setRows(
            snap.docs.map((d) => ({
              ...(fromDb(d.data()) as OutletProduct),
              id: d.id,
            })),
          );
        },
        (e) => console.error('[stok] langganan gagal:', e.message),
      ),
    [scope],
  );
  return rows;
}
