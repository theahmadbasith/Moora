import { useMemo } from 'react';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { salesIn } from '@/domain/insight';
import {
  startOf,
  type Range,
  type ReportItem,
  type ReportSale,
} from '@/domain/report';

/** Pesanan dan isinya untuk satu periode, dalam bentuk yang dipakai semua laporan. */
export function useSales(range: Range, outletId: string) {
  const since = useMemo(() => startOf(range.from), [range.from]);
  const { orders, loading } = useOrders({
    since,
    outletId: outletId || null,
    archive: range,
  });
  const inside = useMemo(() => salesIn(orders, range), [orders, range]);
  const items = useOrderItems(inside);
  return {
    loading,
    sales: inside as unknown as ReportSale[],
    items: items as unknown as ReportItem[],
  };
}
