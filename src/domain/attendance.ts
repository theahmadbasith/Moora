/** Aturan absen. Yang menegakkannya adalah firestore.rules; di sini hanya untuk pesan yang jelas sebelum dikirim. */
import { distanceKm, pointOf, type Point } from './geo';
import type { Attendance } from './payroll';

/** Samakan dengan angka di firestore.rules. */
export const DEFAULT_RADIUS = 150;
export const SHIFT_LIMIT_HOURS = 20;
export const RADII = [50, 100, 150, 300, 500];

interface OutletRule {
  latitude?: number | null;
  longitude?: number | null;
  attendanceRadius?: number | null;
  attendancePhoto?: boolean | null;
}
export interface ClockRule {
  /** Titik outlet bila posisinya harus diperiksa. */
  point: Point | null;
  radius: number;
  photo: boolean;
}

/** Outlet tanpa titik peta tidak bisa diperiksa posisinya. */
export function clockRule(outlet?: OutletRule | null): ClockRule {
  const radius = outlet?.attendanceRadius ?? DEFAULT_RADIUS;
  return {
    point: radius > 0 ? pointOf(outlet) : null,
    radius,
    photo: outlet?.attendancePhoto !== false,
  };
}

const metersText = (meters: number) =>
  meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;

/** Alasan posisi ini ditolak, atau null bila boleh. */
export function placeProblem(
  rule: ClockRule,
  at: (Point & { mock?: boolean }) | null,
): string | null {
  if (!rule.point) return null;
  if (!at) return 'Lokasi perangkat belum terbaca.';
  if (at.mock)
    return 'Perangkat ini memakai lokasi palsu. Matikan aplikasi pengubah lokasi dulu.';
  const meters = distanceKm(rule.point, at) * 1000;
  return meters > rule.radius
    ? `Anda ${metersText(meters)} dari outlet. Absen hanya bisa dalam jarak ${rule.radius} m.`
    : null;
}

export const distanceFrom = (
  outlet: OutletRule | undefined,
  latitude?: number | null,
  longitude?: number | null,
): string | null => {
  const center = pointOf(outlet);
  const at = pointOf({ latitude, longitude });
  return center && at
    ? `${metersText(distanceKm(center, at) * 1000)} dari outlet`
    : null;
};

/** Absen masuk terakhir yang belum ditutup, termasuk shift yang melewati tengah malam. */
export function openShift(
  rows: Attendance[],
  employeeId: string,
  now = Date.now(),
): Attendance | undefined {
  return rows
    .filter(
      (row) =>
        row.employeeId === employeeId &&
        row.status === 'hadir' &&
        row.inAt &&
        !row.outAt &&
        now - Date.parse(row.inAt) < SHIFT_LIMIT_HOURS * 3_600_000,
    )
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/** Membaca "8.05", "0805", atau "08:05" menjadi "08:05". */
export function readClock(text: string): string | null {
  const match = text.trim().match(/^(\d{1,2})[.:]?(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/** Jam koreksi dalam WIB. Jam pulang yang lebih awal dari jam masuk berarti keesokan harinya. */
export function fixedTimes(
  date: string,
  from: string,
  until: string,
): { inAt: string | null; outAt: string | null } {
  const at = (clock: string) => Date.parse(`${date}T${clock}:00+07:00`);
  if (!from) return { inAt: null, outAt: null };
  const start = at(from);
  if (!until) return { inAt: new Date(start).toISOString(), outAt: null };
  let end = at(until);
  if (end <= start) end += 86_400_000;
  return {
    inAt: new Date(start).toISOString(),
    outAt: new Date(end).toISOString(),
  };
}
