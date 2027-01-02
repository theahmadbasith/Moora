/** Setiap cara mencurangi absen yang terpikirkan harus ditolak server, bukan hanya disembunyikan di layar. */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { jakartaDate } from '@/domain/dates';
import { accountDoc } from './seed';

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as any;
const today = () => jakartaDate();
const idOf = (date = today()) => `ani_${date}`;
const HERE = { lat: -7.47, lng: 110.21 };
const PHOTO = 'data:image/jpeg;base64,AAAA';
const HOUR = 3_600_000;

const seed = (run: (db: any) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (context) => {
    await run(context.firestore());
  });
const ticket = (uid = 'kasir', outlet = 'a') =>
  setDoc(doc(as(uid), 'attendance_tickets/ani'), {
    outlet_id: outlet,
    by: uid,
    at: serverTimestamp(),
  });

interface Options {
  uid?: string;
  photo?: boolean;
  at?: unknown;
  date?: string;
  place?: { lat: number; lng: number };
  outlet?: string;
}
function clockIn({
  uid = 'login-ani',
  photo = true,
  at = serverTimestamp(),
  date = today(),
  place = HERE,
  outlet = 'a',
}: Options = {}) {
  const db = as(uid);
  const batch = writeBatch(db);
  if (photo)
    batch.set(doc(db, `attendance_photos/${idOf(date)}_in`), {
      attendance_id: idOf(date),
      employee_id: 'ani',
      outlet_id: outlet,
      at: serverTimestamp(),
      image: PHOTO,
    });
  batch.set(
    doc(db, `attendances/${idOf(date)}`),
    {
      employee_id: 'ani',
      outlet_id: outlet,
      date,
      status: 'hadir',
      in_at: at,
      in_lat: place.lat,
      in_lng: place.lng,
      out_at: null,
      note: '',
      by: 'Ani',
      by_uid: uid,
      updated_at: serverTimestamp(),
    },
    { merge: true },
  );
  return batch.commit();
}
function clockOut({
  uid = 'login-ani',
  photo = true,
  at = serverTimestamp(),
  date = today(),
  place = HERE,
}: Options = {}) {
  const db = as(uid);
  const batch = writeBatch(db);
  if (photo)
    batch.set(doc(db, `attendance_photos/${idOf(date)}_out`), {
      attendance_id: idOf(date),
      employee_id: 'ani',
      outlet_id: 'a',
      at: serverTimestamp(),
      image: PHOTO,
    });
  batch.update(doc(db, `attendances/${idOf(date)}`), {
    out_at: at,
    out_lat: place.lat,
    out_lng: place.lng,
    updated_at: serverTimestamp(),
  });
  return batch.commit();
}
const entered = (hoursAgo: number, date = today()) =>
  seed((db) =>
    setDoc(doc(db, `attendances/${idOf(date)}`), {
      employee_id: 'ani',
      outlet_id: 'a',
      date,
      status: 'hadir',
      in_at: Timestamp.fromMillis(Date.now() - hoursAgo * HOUR),
      out_at: null,
    }),
  );

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moora-absen',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await setDoc(doc(db, 'accounts/admin'), accountDoc('admin'));
    await setDoc(
      doc(db, 'accounts/kasir'),
      accountDoc('kasir', ['a'], { a: { attendance: 'edit' } }),
    );
    await setDoc(
      doc(db, 'accounts/kasirb'),
      accountDoc('kasir', ['b'], { b: { attendance: 'edit' } }),
    );
    for (const id of ['a', 'b'])
      await setDoc(doc(db, `outlets/${id}`), {
        name: id,
        latitude: HERE.lat,
        longitude: HERE.lng,
      });
    for (const id of ['ani', 'budi'])
      await setDoc(doc(db, `employees/${id}`), {
        name: id,
        outlet_id: 'a',
        is_active: true,
        login_uid: `login-${id}`,
      });
  });
});

describe('absen masuk', () => {
  it('diterima dengan PIN sendiri, tiket outlet, lokasi, dan foto', async () => {
    await assertSucceeds(ticket());
    await assertSucceeds(clockIn());
    await seed(async (db) => {
      const row = (await getDoc(doc(db, `attendances/${idOf()}`))).data()!;
      expect(Math.abs(Date.now() - row.in_at.toMillis())).toBeLessThan(10_000);
    });
  });
  it.each<[string, Options]>([
    ['kasir mengabsenkan karyawan tanpa PIN-nya', { uid: 'kasir' }],
    ['karyawan lain titip absen', { uid: 'login-budi' }],
    ['jam dimundurkan', { at: Timestamp.fromMillis(Date.now() - 2 * HOUR) }],
    [
      'jam perangkat dipakai sebagai jam masuk',
      { at: new Date().toISOString() },
    ],
    ['tanggal kemarin', { date: jakartaDate(Date.now() - 24 * HOUR) }],
    ['tanggal besok', { date: jakartaDate(Date.now() + 24 * HOUR) }],
    ['dari rumah', { place: { lat: -7.5, lng: 110.21 } }],
    ['tanpa foto', { photo: false }],
    ['atas nama outlet lain', { outlet: 'b' }],
  ])('ditolak: %s', async (_, options) => {
    await ticket();
    await assertFails(clockIn(options));
  });
  it('ditolak tanpa tiket outlet atau dengan tiket yang sudah basi', async () => {
    await assertFails(clockIn());
    await seed((db) =>
      setDoc(doc(db, 'attendance_tickets/ani'), {
        outlet_id: 'a',
        by: 'kasir',
        at: Timestamp.fromMillis(Date.now() - 5 * 60_000),
      }),
    );
    await assertFails(clockIn());
  });
  it('tiket hanya dari akun outlet itu sendiri', async () => {
    await assertFails(ticket('kasirb', 'a'));
    await assertFails(ticket('login-ani', 'a'));
    await assertSucceeds(ticket('admin', 'a'));
  });
  it('ditolak untuk karyawan yang sudah berhenti', async () => {
    await ticket();
    await seed((db) =>
      updateDoc(doc(db, 'employees/ani'), { is_active: false }),
    );
    await assertFails(clockIn());
  });
  it('tidak bisa diulang untuk mengganti jam', async () => {
    await entered(3);
    await ticket();
    await assertFails(clockIn());
  });
  it('mengikuti pengaturan outlet bila lokasi dan foto dimatikan', async () => {
    await seed((db) =>
      updateDoc(doc(db, 'outlets/a'), {
        attendance_radius: 0,
        attendance_photo: false,
      }),
    );
    await ticket();
    await assertSucceeds(
      clockIn({ photo: false, place: { lat: 1, lng: 100 } }),
    );
  });
});

describe('absen pulang', () => {
  it('diterima sekali, termasuk shift yang melewati tengah malam', async () => {
    const yesterday = jakartaDate(Date.now() - 24 * HOUR);
    await entered(9, yesterday);
    await ticket();
    await assertSucceeds(clockOut({ date: yesterday }));
    await assertFails(clockOut({ date: yesterday }));
  });
  it.each<[string, Options]>([
    ['kasir memulangkan karyawan', { uid: 'kasir' }],
    ['karyawan lain', { uid: 'login-budi' }],
    ['jam dimajukan', { at: Timestamp.fromMillis(Date.now() + 4 * HOUR) }],
    ['dari rumah', { place: { lat: -7.5, lng: 110.21 } }],
    ['tanpa foto', { photo: false }],
  ])('ditolak: %s', async (_, options) => {
    await entered(8);
    await ticket();
    await assertFails(clockOut(options));
  });
  it('ditolak lebih dari 20 jam setelah masuk', async () => {
    const yesterday = jakartaDate(Date.now() - 24 * HOUR);
    await entered(21, yesterday);
    await ticket();
    await assertFails(clockOut({ date: yesterday }));
  });
});

describe('catatan kasir dan koreksi admin', () => {
  const note = (status: string, extra = {}) => ({
    employee_id: 'ani',
    outlet_id: 'a',
    date: today(),
    status,
    in_at: null,
    out_at: null,
    by: 'Kasir',
    by_uid: 'kasir',
    ...extra,
  });
  it('kasir boleh mencatat sakit, tetapi tidak kehadiran', async () => {
    const ref = doc(as('kasir'), `attendances/${idOf()}`);
    await assertFails(setDoc(ref, note('hadir')));
    await assertFails(setDoc(ref, note('hadir', { in_at: serverTimestamp() })));
    await assertSucceeds(setDoc(ref, note('sakit')));
    // Ternyata datang: karyawannya tetap bisa absen sendiri.
    await ticket();
    await assertSucceeds(clockIn());
    await assertFails(setDoc(ref, note('alpa'), { merge: true }));
    await assertFails(deleteDoc(ref));
  });
  it('kasir tidak bisa mencatat hari lain atau outlet lain', async () => {
    const before = jakartaDate(Date.now() - 24 * HOUR);
    await assertFails(
      setDoc(
        doc(as('kasir'), `attendances/${idOf(before)}`),
        note('izin', { date: before }),
      ),
    );
    await assertFails(
      setDoc(
        doc(as('kasirb'), `attendances/${idOf()}`),
        note('izin', { outlet_id: 'b', by_uid: 'kasirb' }),
      ),
    );
  });
  it('koreksi admin selalu meninggalkan jejak yang tidak bisa dihapus', async () => {
    await entered(8);
    const ref = doc(as('admin'), `attendances/${idOf()}`);
    const first = { at: 'x', by: 'Admin', reason: 'Lupa pulang', before: 'y' };
    const fixed = {
      out_at: Timestamp.fromMillis(Date.now() - HOUR),
      by_uid: 'admin',
    };
    await assertFails(updateDoc(ref, fixed));
    await assertFails(deleteDoc(ref));
    await assertSucceeds(updateDoc(ref, { ...fixed, fixes: [first] }));
    await assertFails(updateDoc(ref, { ...fixed, fixes: [] }));
    await assertFails(
      updateDoc(ref, { ...fixed, fixes: [{ ...first, reason: 'Lain' }] }),
    );
    await assertFails(
      updateDoc(doc(as('kasir'), `attendances/${idOf()}`), {
        ...fixed,
        by_uid: 'kasir',
        fixes: [first, { ...first, reason: 'Palsu' }],
      }),
    );
  });
  it('foto hanya dilihat pengelola dan tidak bisa diganti', async () => {
    await ticket();
    await clockIn();
    const path = `attendance_photos/${idOf()}_in`;
    await assertSucceeds(getDoc(doc(as('admin'), path)));
    await assertFails(getDoc(doc(as('kasir'), path)));
    await assertFails(getDoc(doc(as('login-budi'), path)));
    await assertFails(updateDoc(doc(as('login-ani'), path), { image: 'x' }));
  });
  it('kasir tidak bisa memasang login karyawan miliknya sendiri', async () => {
    await assertFails(
      updateDoc(doc(as('kasir'), 'employees/ani'), { login_uid: 'kasir' }),
    );
    await assertFails(
      updateDoc(doc(as('kasir'), 'outlets/a'), { attendance_radius: 0 }),
    );
  });
});
