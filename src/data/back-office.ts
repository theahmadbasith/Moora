import { useEffect, useState } from 'react';
import {
  arrayUnion,
  collection,
  doc,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { fromDb, toDb } from '@/hooks/db-hooks';
import { outletProductId } from '@/domain/menu';
import { attendanceId, type Attendance } from '@/domain/payroll';
import type { Receivable, ReceivablePayment } from '@/domain/receivable';
import { useOutletScope } from './scope';
import { settle } from './sync';

// ---- Piutang ----
/** Dokumen lama atau yang belum punya pembayaran tetap aman dihitung. */
export const asReceivable = (row: Receivable): Receivable => ({
  ...row,
  total: Number(row.total) || 0,
  lines: row.lines ?? [],
  payments: row.payments ?? [],
});

/** Ditambahkan, bukan ditulis ulang, jadi dua perangkat tidak saling menghapus pembayaran. */
export const addReceivablePayment = (
  id: string,
  payment: Omit<ReceivablePayment, 'id'>,
) =>
  settle(
    updateDoc(doc(db, 'receivables', id), {
      payments: arrayUnion(toDb({ ...payment, id: crypto.randomUUID() })),
    }),
  );

// ---- Absensi ----
export function useAttendance(from: string, to: string): Attendance[] {
  const scope = useOutletScope();
  const [rows, setRows] = useState<Attendance[]>([]);
  useEffect(() => {
    setRows([]);
    // Kasir hanya boleh membaca outletnya. Tanggalnya disaring di perangkat supaya tidak perlu indeks gabungan.
    const wanted = scope
      ? query(collection(db, 'attendances'), where('outlet_id', '==', scope))
      : query(
          collection(db, 'attendances'),
          where('date', '>=', from),
          where('date', '<=', to),
        );
    return onSnapshot(
      wanted,
      (snap) =>
        setRows(
          snap.docs
            .map((d) => ({ ...(fromDb(d.data()) as Attendance), id: d.id }))
            .filter((row) => row.date >= from && row.date <= to),
        ),
      (error) => console.error('[absensi]', error.message),
    );
  }, [scope, from, to]);
  return rows;
}

export const saveAttendance = (row: Omit<Attendance, 'id'>, by: string) =>
  settle(
    setDoc(
      doc(db, 'attendances', attendanceId(row.employeeId, row.date)),
      toDb({ ...row, by, updatedAt: new Date().toISOString() }),
    ),
  );

// ---- Karyawan ----
/** Data diri dan gaji disimpan bersama atau tidak sama sekali. */
export function saveEmployee(
  id: string,
  person: Record<string, unknown>,
  pay: Record<string, unknown>,
) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'employees', id), toDb({ ...person, id }));
  batch.set(doc(db, 'employee_pay', id), toDb({ ...pay, id }));
  return settle(batch.commit());
}

/** ID pengeluarannya tetap, jadi menyimpan ulang hanya memperbarui catatan yang sama. */
export const saveExpenseAs = (id: string, expense: Record<string, unknown>) =>
  settle(
    setDoc(
      doc(db, 'expenses', id),
      toDb({ ...expense, id, createdAt: new Date().toISOString() }),
    ),
  );

// ---- Tagihan rutin ----
/** Mencatat pengeluaran dan memajukan jatuh tempo dalam satu kelompok tulisan. */
export function payBill(
  billId: string,
  next: string,
  expenseId: string,
  expense: Record<string, unknown>,
) {
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'expenses', expenseId),
    toDb({ ...expense, id: expenseId, createdAt: new Date().toISOString() }),
  );
  batch.update(doc(db, 'recurring_bills', billId), { next_date: next });
  return settle(batch.commit());
}

// ---- Mutasi antar outlet ----
export interface TransferLine {
  productId: string;
  name: string;
  quantity: number;
}
export interface Transfer {
  id: string;
  fromOutletId: string;
  toOutletId: string;
  lines: TransferLine[];
  date: string;
  by: string;
  notes: string;
}

/** Stok outlet asal berkurang dan outlet tujuan bertambah dalam satu kelompok, jadi barang tidak pernah hilang di jalan. */
export function transferStock(transfer: Omit<Transfer, 'id' | 'date'>) {
  const id = crypto.randomUUID();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'stock_transfers', id),
    toDb({ ...transfer, id, date: new Date().toISOString() }),
  );
  for (const line of transfer.lines) {
    const at = (outletId: string) =>
      doc(db, 'outlet_products', outletProductId(outletId, line.productId));
    batch.update(at(transfer.fromOutletId), {
      stock: increment(-line.quantity),
    });
    batch.update(at(transfer.toOutletId), { stock: increment(line.quantity) });
  }
  return settle(batch.commit());
}
