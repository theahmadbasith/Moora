import { addDays, addMonths } from './calendar';

/** Target omzet bulanan: sudah sampai mana, perkiraan akhir bulan, dan yang perlu dikejar per hari. */
export interface DayTotal {
  /** yyyy-mm-dd menurut WIB. */
  date: string;
  total: number;
  count: number;
}
export type Pace = 'tercapai' | 'sesuai' | 'tertinggal' | 'awal';
export interface MonthPace {
  target: number;
  achieved: number;
  /** Bagian target yang sudah terkumpul, boleh lebih dari satu. */
  share: number;
  /** Bagian bulan yang seharusnya sudah terkumpul sampai kemarin. */
  due: number;
  projection: number | null;
  /** Yang perlu dijual tiap hari, termasuk hari ini, supaya target tercapai. */
  perDay: number;
  daysLeft: number;
  pace: Pace;
}

/** Hari yang dipakai untuk menebak akhir bulan. Kurang dari ini tebakannya terlalu kasar. */
const ENOUGH = 3;
/** Masih dianggap sesuai bila perkiraan akhir bulan paling sedikit sekian bagian dari target. */
const CLOSE = 0.97;

const weekday = (date: string): number =>
  new Date(`${date}T12:00:00Z`).getUTCDay();

/** Semua tanggal di bulan yang memuat `date`. */
export function monthDates(date: string): string[] {
  const first = `${date.slice(0, 7)}-01`;
  const length = Number(addDays(addMonths(first, 1), -1).slice(8));
  return Array.from({ length }, (_, index) => addDays(first, index));
}

/** Jumlah beberapa outlet per tanggal. Tanggal tanpa penjualan bernilai nol. */
export function dayTotals(rows: DayTotal[], dates: string[]): DayTotal[] {
  const byDate = new Map(
    dates.map((date) => [date, { date, total: 0, count: 0 }]),
  );
  for (const row of rows) {
    const day = byDate.get(row.date);
    if (!day) continue;
    day.total += Number(row.total) || 0;
    day.count += Number(row.count) || 0;
  }
  return [...byDate.values()];
}

/**
 * Hari yang belum lewat ditebak dari rata-rata hari yang sama di bulan ini, karena akhir pekan
 * biasanya jauh lebih ramai. Hari ini sendiri belum selesai, jadi tidak ikut dirata-rata.
 */
export function project(days: DayTotal[], today: string): number | null {
  const first = days.find((day) => day.total > 0)?.date;
  const past = days.filter(
    (day) => first && day.date >= first && day.date < today,
  );
  if (past.length < ENOUGH) return null;
  const average = (rows: DayTotal[]): number =>
    rows.reduce((sum, day) => sum + day.total, 0) / rows.length;
  const usual = average(past);
  return Math.round(
    days.reduce((sum, day) => {
      if (day.date < today) return sum + day.total;
      const same = past.filter(
        (entry) => weekday(entry.date) === weekday(day.date),
      );
      return sum + Math.max(day.total, same.length ? average(same) : usual);
    }, 0),
  );
}

export function monthPace(
  target: number,
  days: DayTotal[],
  today: string,
): MonthPace {
  const achieved = days.reduce((sum, day) => sum + day.total, 0);
  const passed = days.filter((day) => day.date < today).length;
  const daysLeft = days.length - passed;
  const projection = project(days, today);
  return {
    target,
    achieved,
    share: target > 0 ? achieved / target : 0,
    due: days.length ? passed / days.length : 0,
    projection,
    perDay:
      daysLeft > 0 ? Math.ceil(Math.max(0, target - achieved) / daysLeft) : 0,
    daysLeft,
    pace:
      achieved >= target
        ? 'tercapai'
        : projection === null
          ? 'awal'
          : projection >= target * CLOSE
            ? 'sesuai'
            : 'tertinggal',
  };
}

/** Kotak kalender dari Senin. Null untuk kotak sebelum tanggal satu. */
export function monthGrid(days: DayTotal[]): (DayTotal | null)[] {
  if (!days.length) return [];
  const lead = (weekday(days[0].date) + 6) % 7;
  return [...Array.from({ length: lead }, () => null), ...days];
}

/** Tingkat warna 0 sampai 4 dibanding hari teramai. Nol hanya untuk hari tanpa penjualan. */
export const heat = (total: number, max: number): number =>
  total <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil((total / max) * 4));
