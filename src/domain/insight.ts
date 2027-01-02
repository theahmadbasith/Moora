import { addDays, daysIn, inRange, type Range } from './report';
import type { Rank, Sale } from './sales';

/** Periode sebelumnya dengan panjang yang sama, tepat sebelum periode yang dipilih. */
export function previousRange(range: Range): Range {
  const days = daysIn(range);
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

/** Selisih dalam persen. Null bila periode sebelumnya kosong, karena kenaikan dari nol tidak punya arti. */
export function change(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
}

export const WEEKDAYS = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

export interface BusyHours {
  /** Baris adalah hari dari Senin, kolom adalah jam 0 sampai 23. Isinya jumlah transaksi lunas, atau bobot yang diminta. */
  grid: number[][];
  max: number;
  /** Jam buka yang terlihat di grafik: dari transaksi paling pagi sampai paling malam. */
  from: number;
  to: number;
  peak: { day: number; hour: number; count: number } | null;
}

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jakarta',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
});
const ENGLISH = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Hari (0 berarti Senin) dan jam menurut WIB. Null bila tanggalnya rusak. */
export function dayAndHour(
  date: string | Date,
): { day: number; hour: number } | null {
  const time = new Date(date);
  if (Number.isNaN(time.getTime())) return null;
  const parts = clock.formatToParts(time);
  const day = ENGLISH.indexOf(
    parts.find((part) => part.type === 'weekday')?.value ?? '',
  );
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  return day >= 0 && hour >= 0 && hour < 24 ? { day, hour } : null;
}

/** `weigh` menentukan yang dihitung: kosong berarti transaksi, bisa juga rupiah atau porsi satu menu. */
export function busyHours<T extends Pick<Sale, 'status' | 'date'>>(
  sales: T[],
  weigh: (sale: T) => number = () => 1,
): BusyHours {
  const grid = WEEKDAYS.map(() => Array.from({ length: 24 }, () => 0));
  for (const sale of sales) {
    if (sale.status !== 'lunas') continue;
    const at = dayAndHour(sale.date);
    if (at) grid[at.day][at.hour] += Number(weigh(sale)) || 0;
  }
  let peak: BusyHours['peak'] = null;
  let from = 23;
  let to = 0;
  grid.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (!count) return;
      from = Math.min(from, hour);
      to = Math.max(to, hour);
      if (!peak || count > peak.count) peak = { day, hour, count };
    }),
  );
  const found = peak as BusyHours['peak'];
  return {
    grid,
    max: found?.count ?? 0,
    from: found ? from : 0,
    to: found ? to : 23,
    peak: found,
  };
}

export interface Part {
  label: string;
  value: number;
  percent: number;
  /** Nomor warna tetap, atau null untuk gabungan sisanya. */ color:
    number | null;
}

/** Bagian terbesar dari keseluruhan. Sisanya digabung supaya warnanya tidak pernah lebih dari yang bisa dibedakan mata. */
export function parts(
  rows: Pick<Rank, 'label' | 'value'>[],
  limit = 5,
): Part[] {
  const filled = rows
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = filled.reduce((sum, row) => sum + row.value, 0);
  const percent = (value: number) => Math.round((value / total) * 1000) / 10;
  const shown = filled.slice(
    0,
    filled.length === limit + 1 ? limit - 1 : limit,
  );
  const rest = filled
    .slice(shown.length)
    .reduce((sum, row) => sum + row.value, 0);
  return [
    ...shown.map((row, color) => ({
      label: row.label,
      value: row.value,
      percent: percent(row.value),
      color,
    })),
    ...(rest
      ? [{ label: 'Lainnya', value: rest, percent: percent(rest), color: null }]
      : []),
  ];
}

/** Ringkasan kalimat dari angka yang sudah dihitung. Hanya menyebut hal yang benar-benar terjadi. */
export function highlights(input: {
  total: number;
  before: number;
  busy: BusyHours;
  best?: { label: string; value: number };
  days: number;
}): string[] {
  const { total, before, busy, best, days } = input;
  const moved = change(total, before);
  const lines: string[] = [];
  if (moved !== null && Math.abs(moved) >= 1)
    lines.push(
      `Penjualan ${moved > 0 ? 'naik' : 'turun'} ${Math.abs(moved).toLocaleString('id-ID')}% dari ${days === 1 ? 'hari' : `${days} hari`} sebelumnya.`,
    );
  if (busy.peak && busy.peak.count > 1)
    lines.push(
      `Paling ramai ${WEEKDAYS[busy.peak.day]} jam ${String(busy.peak.hour).padStart(2, '0')}.00, ${busy.peak.count} transaksi.`,
    );
  if (best && best.value > 0)
    lines.push(
      `${best.label} paling laku, ${best.value.toLocaleString('id-ID')} terjual.`,
    );
  return lines;
}

export const salesIn = <T extends { date: string | Date }>(
  rows: T[],
  range: Range,
): T[] => rows.filter((row) => inRange(row.date, range));
