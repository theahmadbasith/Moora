/** Perhitungan kalender memakai teks YYYY-MM-DD supaya tidak bergeser karena zona waktu. */
export const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
export const MONTHS_SHORT = MONTHS.map((name) => name.slice(0, 3));
export const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export interface CalendarDay {
  iso: string;
  day: number;
  outside: boolean;
}

const pad = (value: number) => String(value).padStart(2, '0');
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const isIsoDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(utc(value).getTime()) &&
  utc(value).toISOString().startsWith(value);

export const isoOf = (year: number, month: number, day: number): string =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

export function addDays(iso: string, count: number): string {
  const date = utc(iso);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Geser bulan. Tanggal 31 menjadi hari terakhir bila bulan tujuan lebih pendek. */
export function addMonths(iso: string, count: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return isoOf(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    Math.min(day, last),
  );
}

/** Enam minggu penuh mulai Senin, supaya tinggi kalender tidak berubah antar bulan. */
export function monthGrid(year: number, month: number): CalendarDay[] {
  const first = new Date(Date.UTC(year, month, 1));
  const start = addDays(isoOf(year, month, 1), -((first.getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const iso = addDays(start, index);
    return {
      iso,
      day: Number(iso.slice(8)),
      outside: Number(iso.slice(5, 7)) !== month + 1,
    };
  });
}

export function longDate(iso: string): string {
  const date = utc(iso);
  return `${DAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function shortDate(iso: string): string {
  const date = utc(iso);
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** Ujung rentang yang dipilih terbalik ditukar. */
export const orderRange = (
  a: string,
  b: string,
): { from: string; to: string } =>
  a <= b ? { from: a, to: b } : { from: b, to: a };
