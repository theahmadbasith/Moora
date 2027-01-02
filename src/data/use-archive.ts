import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  documentId,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import {
  archiveMonths,
  expandArchive,
  type ArchiveDoc,
  type ArchivedSale,
} from '@/domain/archive';
import { inRange, type Range } from '@/domain/report';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { db } from '@/lib/firebase';
import { useOutletScope } from './scope';

/** Arsip tidak pernah berubah, jadi bulan yang sudah dibuka tidak dibaca lagi. */
const opened = new Map<string, Promise<ArchivedSale[]>>();

function openMonth(outletId: string, month: string): Promise<ArchivedSale[]> {
  const key = `${outletId}_${month}`;
  const known = opened.get(key);
  if (known) return known;
  const loading = getDocs(
    query(
      collection(db, 'sales_archive'),
      where('outlet_id', '==', outletId),
      where(documentId(), '>=', `${key}-01`),
      where(documentId(), '<=', `${key}-31`),
    ),
  ).then((snap) =>
    snap.docs.flatMap((entry) => expandArchive(entry.data() as ArchiveDoc)),
  );
  opened.set(key, loading);
  loading.catch(() => opened.delete(key));
  return loading;
}

const NONE: ArchivedSale[] = [];

/** Penjualan dari aplikasi kasir sebelumnya. Tidak membaca apa pun bila outletnya tidak punya arsip. */
export function useArchive(range?: Range, outletId?: string | null) {
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const only = scope ?? outletId ?? null;
  const from = range?.from;
  const to = range?.to;
  const wanted = useMemo(
    () =>
      from && to
        ? outlets
            .filter((o) => !only || String(o.id) === only)
            .flatMap((o) =>
              archiveMonths({ from, to }, o.archiveFrom, o.archiveUntil).map(
                (month) => `${o.id}|${month}`,
              ),
            )
            .join(',')
        : '',
    [outlets, only, from, to],
  );
  const [state, setState] = useState<{ key: string; rows: ArchivedSale[] }>({
    key: '',
    rows: NONE,
  });
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    Promise.all(
      wanted.split(',').map((part) => {
        const [outlet, month] = part.split('|');
        return openMonth(outlet, month);
      }),
    )
      .then((rows) => {
        if (alive) setState({ key: wanted, rows: rows.flat() });
      })
      .catch((e) => {
        console.error('[arsip]', e.message);
        if (alive) setState({ key: wanted, rows: NONE });
      });
    return () => {
      alive = false;
    };
  }, [wanted]);
  const ready = state.key === wanted;
  const rows = useMemo(
    () =>
      wanted && ready && from && to
        ? state.rows.filter((row) => inRange(row.date, { from, to }))
        : NONE,
    [wanted, ready, state, from, to],
  );
  return { rows, loading: !!wanted && !ready };
}
