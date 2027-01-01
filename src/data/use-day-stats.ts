import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import type { DayTotal } from '@/domain/target';
import { db } from '@/lib/firebase';
import { useOutletScope } from './scope';

export type OutletDay = DayTotal & { outletId: string };

/**
 * Ringkasan harian yang ditulis bersama tiap transaksi. Sebulan hanya satu dokumen per outlet
 * per hari, jadi jauh lebih ringan daripada membaca semua pesanannya.
 */
export function useDayStats(from: string, to: string) {
  const scope = useOutletScope();
  const [state, setState] = useState<{ rows: OutletDay[]; loading: boolean }>({
    rows: [],
    loading: true,
  });
  useEffect(() => {
    setState({ rows: [], loading: true });
    // Kasir hanya boleh membaca outletnya. Tanggalnya disaring di perangkat supaya tidak perlu indeks gabungan.
    const wanted = scope
      ? query(collection(db, 'daily_stats'), where('outlet_id', '==', scope))
      : query(
          collection(db, 'daily_stats'),
          where('date', '>=', from),
          where('date', '<=', to),
        );
    return onSnapshot(
      wanted,
      (snap) =>
        setState({
          loading: false,
          rows: snap.docs
            .map((entry) => entry.data())
            .filter((row) => row.date >= from && row.date <= to)
            .map((row) => ({
              outletId: String(row.outlet_id),
              date: String(row.date),
              total: Number(row.total) || 0,
              count: Number(row.count) || 0,
            })),
        }),
      (error) => {
        console.error('[ringkasan harian]', error.message);
        setState({ rows: [], loading: false });
      },
    );
  }, [scope, from, to]);
  return state;
}
