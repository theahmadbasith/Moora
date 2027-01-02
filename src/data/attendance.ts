/**
 * Absensi. Jam, tempat, orang, dan fotonya diperiksa firestore.rules: karyawan masuk dengan PIN-nya sendiri
 * sebagai login kedua, dan jamnya selalu jam server. Kasir atau jam perangkat tidak bisa memalsukannya.
 */
import { useEffect, useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { jakartaDate } from '@/domain/dates';
import type { Point } from '@/domain/geo';
import {
  attendanceId,
  type Attendance,
  type AttendanceFix,
  type Employee,
  type Presence,
} from '@/domain/payroll';
import { friendlyError, withTimeout } from '@/features/auth/auth';
import { fromDb, toDb } from '@/hooks/db-hooks';
import { auth, db, secondDb, withSecondAuth } from '@/lib/firebase';
import { useOutletScope } from './scope';
import { isOnline, settle } from './sync';

type Side = 'in' | 'out';
const iso = (value: unknown): string | null =>
  value instanceof Timestamp
    ? value.toDate().toISOString()
    : ((value as string | null | undefined) ?? null);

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
            .map((d) => {
              const row = fromDb(d.data()) as Attendance;
              return {
                ...row,
                id: d.id,
                inAt: iso(row.inAt),
                outAt: iso(row.outAt),
              };
            })
            .filter((row) => row.date >= from && row.date <= to),
        ),
      (error) => console.error('[absensi]', error.message),
    );
  }, [scope, from, to]);
  return rows;
}

const PIN_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'PIN salah.',
  'auth/wrong-password': 'PIN salah.',
  'auth/user-not-found': 'PIN karyawan ini perlu dibuat ulang oleh admin.',
  'auth/too-many-requests':
    'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  'permission-denied':
    'Server menolak absen ini. Pastikan Anda berada di outlet dan belum absen sebelumnya.',
};
const clockError = (e: unknown): Error => {
  const message = PIN_ERRORS[(e as { code?: string })?.code ?? ''];
  return message ? new Error(message) : friendlyError(e);
};

export interface ClockInput {
  person: Employee;
  /** Outlet dan tanggal absen masuknya. Saat pulang, diambil dari catatan masuknya. */
  outletId: string;
  date: string;
  side: Side;
  pin: string;
  photo: string | null;
  at: Point | null;
}

/** Mencatat masuk atau pulang. Selesai hanya setelah server menerimanya. */
export async function clock(input: ClockInput): Promise<void> {
  const { person, outletId, side, pin, photo, at } = input;
  if (!person.loginEmail)
    throw new Error('PIN karyawan ini belum dibuat admin.');
  if (!isOnline())
    throw new Error('Absen butuh internet karena jamnya diambil dari server.');
  const id = attendanceId(person.id, input.date);
  const place = {
    [`${side}_at`]: serverTimestamp(),
    [`${side}_lat`]: at?.latitude ?? null,
    [`${side}_lng`]: at?.longitude ?? null,
    updated_at: serverTimestamp(),
  };
  try {
    // Tiket dari akun outlet: PIN saja tidak cukup untuk absen dari perangkat lain.
    await withTimeout(
      runTransaction(db, async (tx) => {
        tx.set(doc(db, 'attendance_tickets', person.id), {
          outlet_id: outletId,
          by: auth.currentUser?.uid ?? null,
          at: serverTimestamp(),
        });
      }),
    );
    await withSecondAuth(async (second) => {
      await withTimeout(
        signInWithEmailAndPassword(second, person.loginEmail!, pin),
      );
      const own = secondDb(second);
      await withTimeout(
        runTransaction(own, async (tx) => {
          if (photo)
            tx.set(doc(own, 'attendance_photos', `${id}_${side}`), {
              attendance_id: id,
              employee_id: person.id,
              outlet_id: outletId,
              at: serverTimestamp(),
              image: photo,
            });
          const ref = doc(own, 'attendances', id);
          if (side === 'out') tx.update(ref, place);
          else
            tx.set(
              ref,
              {
                employee_id: person.id,
                outlet_id: outletId,
                date: input.date,
                status: 'hadir',
                out_at: null,
                note: '',
                by: person.name,
                by_uid: second.currentUser!.uid,
                ...place,
              },
              { merge: true },
            );
        }),
      );
    });
  } catch (e) {
    throw clockError(e);
  }
}

/** Izin, sakit, atau tanpa kabar untuk hari ini. Tidak bisa menimpa absen yang sudah tercatat. */
export const markAbsent = (
  person: Employee,
  status: Exclude<Presence, 'hadir'>,
  by: string,
) => {
  const date = jakartaDate();
  return settle(
    setDoc(
      doc(db, 'attendances', attendanceId(person.id, date)),
      {
        employee_id: person.id,
        outlet_id: String(person.outletId),
        date,
        status,
        in_at: null,
        out_at: null,
        note: '',
        by,
        by_uid: auth.currentUser?.uid ?? null,
        updated_at: serverTimestamp(),
      },
      { merge: true },
    ),
  );
};

/** Koreksi admin. Keadaan sebelumnya dan alasannya ikut tersimpan dan tidak bisa dihapus dari catatan. */
export const fixAttendance = (
  row: Pick<Attendance, 'employeeId' | 'outletId' | 'date'>,
  next: Pick<Attendance, 'status' | 'inAt' | 'outAt'>,
  fix: AttendanceFix,
) => {
  const time = (value: string | null) =>
    value ? Timestamp.fromDate(new Date(value)) : null;
  return settle(
    setDoc(
      doc(db, 'attendances', attendanceId(row.employeeId, row.date)),
      {
        employee_id: row.employeeId,
        outlet_id: String(row.outletId),
        date: row.date,
        status: next.status,
        in_at: time(next.inAt),
        out_at: time(next.outAt),
        by: fix.by,
        by_uid: auth.currentUser?.uid ?? null,
        fixes: arrayUnion(toDb(fix)),
        updated_at: serverTimestamp(),
      },
      { merge: true },
    ),
  );
};

export async function attendancePhoto(
  id: string,
  side: Side,
): Promise<string | null> {
  const found = await withTimeout(
    getDoc(doc(db, 'attendance_photos', `${id}_${side}`)),
  );
  return (found.data()?.image as string) ?? null;
}

const KEEP_DAYS = 90;
/** Foto absen hanya disimpan tiga bulan. Dibersihkan sedikit demi sedikit saat admin membuka halamannya. */
export async function dropOldPhotos(): Promise<void> {
  const old = await getDocs(
    query(
      collection(db, 'attendance_photos'),
      where(
        'at',
        '<',
        Timestamp.fromMillis(Date.now() - KEEP_DAYS * 86_400_000),
      ),
      limit(100),
    ),
  );
  await Promise.all(old.docs.map((d) => deleteDoc(d.ref)));
}
