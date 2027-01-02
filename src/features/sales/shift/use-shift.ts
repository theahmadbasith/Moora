import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { arrayUnion, doc, setDoc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import {
  dbInsert,
  fromDb,
  toDb,
  useDbQuery,
  type PaymentMethod,
} from '@/hooks/db-hooks';
import { askPin } from '@/features/auth/pin';
import { usePermissions } from '@/hooks/use-permissions';
import { liveKey, liveReady, liveRows, watch } from '@/data/live';
import { cashLookup, CASH, isCashMethod } from '@/data/payment-methods';
import { settle } from '@/data/sync';
import { useOrderItems, useOrders } from '@/data/use-orders';
import {
  summarizeShift,
  type CashMove,
  type ShiftSummary,
} from '@/domain/shift';
import { db } from '@/lib/firebase';

export interface Shift {
  id: string;
  outletId: string;
  outletName: string;
  status: 'open' | 'closed';
  openedAt: string;
  openedBy: string;
  openingCash: number;
  cashMoves?: CashMove[];
  closedAt?: string;
  closedBy?: string;
  expectedCash?: number;
  countedCash?: number;
  notes?: string;
  /** Rincian pecahan uang saat ditutup. */
  cashCount?: Record<string, number>;
  /** Ringkasan saat ditutup, supaya laporan lama tidak berubah. */
  summary?: ShiftSummary;
}

const rejected = (what: string) => (e: Error) =>
  toast.error(`${what} ditolak server`, {
    description: e.message,
    duration: Infinity,
  });

/** Shift milik satu outlet, terbaru di atas. Tanpa outlet, isinya shift semua outlet. */
export function useShifts(outletId: string | null) {
  const key = liveKey('shifts', outletId);
  const subscribe = useCallback(
    (l: () => void) => watch('shifts', outletId, fromDb, l),
    [outletId],
  );
  const rows = useSyncExternalStore(subscribe, () => liveRows(key)) as Shift[];
  const ready = useSyncExternalStore(subscribe, () => liveReady(key));
  const shifts = useMemo(
    () => [...rows].sort((a, b) => b.openedAt.localeCompare(a.openedAt)),
    [rows],
  );
  return {
    shifts,
    open: shifts.find((s) => s.status === 'open') ?? null,
    loading: !ready,
  };
}

/** Hitungan shift yang sedang berjalan. */
export function useShiftSummary(shift: Shift) {
  const since = useMemo(() => new Date(shift.openedAt), [shift.openedAt]);
  const { orders, loading } = useOrders({
    since,
    outletId: shift.outletId,
    closedToo: true,
  });
  const items = useOrderItems(orders);
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const summary = useMemo(() => {
    const byOrder = new Map<string, typeof items>();
    for (const i of items)
      byOrder.set(String(i.transactionId), [
        ...(byOrder.get(String(i.transactionId)) ?? []),
        i,
      ]);
    const names = new Map(methods.map((m) => [String(m.id), m.name]));
    return summarizeShift(
      shift,
      orders.map((o) => ({
        ...o,
        items: byOrder.get(String(o.id)) ?? [],
      })) as Parameters<typeof summarizeShift>[1],
      cashLookup(methods),
      (id) => names.get(id),
    );
  }, [shift, orders, items, methods]);
  return { summary, loading };
}

export function useShiftActions() {
  const { authData, canEdit } = usePermissions();
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const [busy, setBusy] = useState(false);
  const by = authData.name || authData.username || '-';
  /** Tiap tindakan disahkan dengan PIN kasir lebih dulu. */
  const run = async (
    title: string,
    work: () => Promise<unknown>,
  ): Promise<boolean> => {
    if (!(await askPin(title))) return false;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    canManage: canEdit('shifts'),
    canLogExpense: canEdit('expenses'),
    open: (outlet: { id: string; name: string }, openingCash: number) =>
      run('Buka shift', () =>
        settle(
          setDoc(
            doc(db, 'shifts', crypto.randomUUID()),
            toDb({
              outletId: outlet.id,
              outletName: outlet.name,
              status: 'open',
              openedAt: new Date().toISOString(),
              openedBy: by,
              openingCash,
              cashMoves: [],
            }),
          ),
          rejected('Buka shift'),
        ),
      ),
    move: (
      shift: Shift,
      type: CashMove['type'],
      amount: number,
      note: string,
      expense: boolean,
    ) =>
      run(type === 'out' ? 'Kas keluar' : 'Kas masuk', async () => {
        const at = new Date().toISOString();
        await settle(
          updateDoc(doc(db, 'shifts', shift.id), {
            cash_moves: arrayUnion({
              id: crypto.randomUUID(),
              type,
              amount,
              note,
              at,
              by,
            }),
          }),
          rejected('Catatan kas'),
        );
        if (type === 'out' && expense) {
          await dbInsert('expenses', {
            title: note,
            categoryId: '',
            amount,
            paymentMethodId: methods.find(isCashMethod)?.id ?? CASH.id,
            date: new Date().toLocaleDateString('sv-SE', {
              timeZone: 'Asia/Jakarta',
            }),
            notes: 'Kas kecil dari laci',
            outletId: shift.outletId,
            createdAt: at,
          });
        }
      }),
    close: (
      shift: Shift,
      summary: ShiftSummary,
      countedCash: number,
      cashCount: Record<string, number>,
      notes: string,
    ): Promise<Shift | null> => {
      const patch = {
        status: 'closed' as const,
        closedAt: new Date().toISOString(),
        closedBy: by,
        expectedCash: summary.expected,
        countedCash,
        cashCount,
        notes,
        summary: { ...summary, products: summary.products.slice(0, 50) },
      };
      return run('Tutup shift', () =>
        settle(
          updateDoc(doc(db, 'shifts', shift.id), toDb(patch)),
          rejected('Tutup shift'),
        ),
      ).then((ok) => (ok ? { ...shift, ...patch } : null));
    },
  };
}
