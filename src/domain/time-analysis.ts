/** Kapan outlet, menu, dan cabang paling ramai. Semua jam dan hari memakai WIB. */
import { busyHours, dayAndHour, WEEKDAYS, type BusyHours } from './insight';
import {
  addDays,
  daysIn,
  type Range,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
  type ReportTable,
} from './report';
import type { ChartData } from './sales';

export type Measure = 'transaksi' | 'penjualan' | 'porsi';

/** Bagian hari yang dipakai pemilik toko saat mengatur jam kerja dan promo. */
export const DAY_PARTS = [
  { name: 'Dini hari', from: 0, to: 4 },
  { name: 'Pagi', from: 5, to: 10 },
  { name: 'Siang', from: 11, to: 14 },
  { name: 'Sore', from: 15, to: 17 },
  { name: 'Malam', from: 18, to: 23 },
] as const;

export const hourText = (hour: number): string =>
  `${String(hour).padStart(2, '0')}.00`;
/** Rentang satu jam, misalnya `12.00 sampai 13.00`. */
export const hourSpan = (hour: number): string =>
  `${hourText(hour)} sampai ${hourText((hour + 1) % 24)}`;

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);
const share = (part: number, whole: number): number =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;
const round1 = (value: number): number => Math.round(value * 10) / 10;

export const byHour = (busy: BusyHours): number[] =>
  Array.from({ length: 24 }, (_, hour) =>
    sum(busy.grid.map((row) => row[hour])),
  );
export const byWeekday = (busy: BusyHours): number[] => busy.grid.map(sum);

/** Posisi nilai terbesar. Null bila semuanya nol. Yang lebih awal menang saat sama besar. */
export function top(values: number[]): number | null {
  const max = Math.max(...values, 0);
  return max > 0 ? values.indexOf(max) : null;
}

/** Berapa kali tiap hari muncul di dalam periode, mulai Senin. */
export function weekdayCounts(range: Range): number[] {
  const counts = WEEKDAYS.map(() => 0);
  for (let i = 0; i < daysIn(range); i++) {
    const day = new Date(`${addDays(range.from, i)}T12:00:00Z`).getUTCDay();
    counts[(day + 6) % 7] += 1;
  }
  return counts;
}

/**
 * Rata-rata per hari. Jumlah mentah menyesatkan: dalam 30 hari ada hari yang muncul lima kali dan ada yang empat kali.
 */
export function weekdayAverages(busy: BusyHours, range: Range): number[] {
  const counts = weekdayCounts(range);
  return byWeekday(busy).map((value, day) =>
    counts[day] ? round1(value / counts[day]) : 0,
  );
}

const itemsByOrder = (items: ReportItem[]): Map<string, ReportItem[]> => {
  const map = new Map<string, ReportItem[]>();
  for (const item of items) {
    const id = String(item.transactionId);
    const list = map.get(id);
    if (list) list.push(item);
    else map.set(id, [item]);
  }
  return map;
};

/** Jumlah per hari dan jam untuk satu ukuran, bisa dibatasi ke satu menu. */
export function busyBy(
  sales: ReportSale[],
  items: ReportItem[],
  measure: Measure,
  productId = '',
): BusyHours {
  const rows = itemsByOrder(items);
  return busyHours(sales, (sale) => {
    const own = (rows.get(String(sale.id)) ?? []).filter(
      (item) => !productId || String(item.productId) === productId,
    );
    if (measure === 'porsi') return sum(own.map((item) => item.quantity));
    if (!productId) return measure === 'penjualan' ? sale.total : 1;
    return measure === 'penjualan'
      ? sum(own.map((item) => item.subtotal))
      : own.length
        ? 1
        : 0;
  });
}

export interface PeakRow {
  id: string;
  name: string;
  total: number;
  hour: number;
  day: number;
  /** Bagian dari jumlahnya yang terjadi di jam teramai, dalam persen. */
  hourShare: number;
  /** Bagian hari dengan jumlah terbesar. */
  part: string;
}

function peakRow(id: string, name: string, busy: BusyHours): PeakRow | null {
  const hours = byHour(busy);
  const hour = top(hours);
  const day = top(byWeekday(busy));
  if (hour === null || day === null) return null;
  const parts = DAY_PARTS.map(({ from, to }) => sum(hours.slice(from, to + 1)));
  return {
    id,
    name,
    total: sum(hours),
    hour,
    day,
    hourShare: share(hours[hour], sum(hours)),
    part: DAY_PARTS[top(parts) ?? 0].name,
  };
}

const ranked = (rows: (PeakRow | null)[]): PeakRow[] =>
  rows
    .filter((row): row is PeakRow => row !== null)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

/** Jam dan hari teramai tiap menu, dihitung dari porsi yang terjual. */
export function productPeaks(
  sales: ReportSale[],
  items: ReportItem[],
): PeakRow[] {
  const byId = new Map(
    sales.filter((s) => s.status === 'lunas').map((s) => [String(s.id), s]),
  );
  const groups = new Map<
    string,
    { name: string; rows: { status: string; date: Date | string; n: number }[] }
  >();
  for (const item of items) {
    const sale = byId.get(String(item.transactionId));
    if (!sale) continue;
    const id = String(item.productId);
    const group = groups.get(id) ?? { name: item.productName, rows: [] };
    group.rows.push({ status: 'lunas', date: sale.date, n: item.quantity });
    groups.set(id, group);
  }
  return ranked(
    [...groups].map(([id, { name, rows }]) =>
      peakRow(
        id,
        name,
        busyHours(rows, (row) => row.n),
      ),
    ),
  );
}

/** Jam dan hari teramai tiap outlet, dihitung dari transaksi. */
export function outletPeaks(
  sales: ReportSale[],
  nameOf: (id: string) => string | undefined,
): PeakRow[] {
  const groups = new Map<string, ReportSale[]>();
  for (const sale of sales) {
    const id = String(sale.outletId ?? '');
    const list = groups.get(id);
    if (list) list.push(sale);
    else groups.set(id, [sale]);
  }
  return ranked(
    [...groups].map(([id, rows]) =>
      peakRow(id, nameOf(id) ?? 'Tanpa outlet', busyHours(rows)),
    ),
  );
}

export interface PartRow {
  name: string;
  hours: string;
  count: number;
  total: number;
  average: number;
  /** Menu dengan porsi terbanyak di bagian hari ini. */
  best: string;
}

/** Pagi, siang, sore, dan malam: berapa ramai, berapa nilainya, dan menu apa yang dicari. */
export function dayParts(sales: ReportSale[], items: ReportItem[]): PartRow[] {
  const counts = busyHours(sales);
  const totals = busyHours(sales, (sale) => sale.total);
  const hoursOf = { count: byHour(counts), total: byHour(totals) };
  const rows = itemsByOrder(items);
  return DAY_PARTS.map(({ name, from, to }) => {
    const count = sum(hoursOf.count.slice(from, to + 1));
    const total = sum(hoursOf.total.slice(from, to + 1));
    const menu = new Map<string, number>();
    for (const sale of sales) {
      if (sale.status !== 'lunas') continue;
      const inside = dayAndHour(sale.date);
      if (!inside || inside.hour < from || inside.hour > to) continue;
      for (const item of rows.get(String(sale.id)) ?? [])
        menu.set(
          item.productName,
          (menu.get(item.productName) ?? 0) + item.quantity,
        );
    }
    const [best] = [...menu].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    return {
      name,
      hours: `${hourText(from)} sampai ${hourText((to + 1) % 24)}`,
      count,
      total,
      average: count ? Math.round(total / count) : 0,
      best: best?.[0] ?? '-',
    };
  });
}

const TITLES: Record<Measure, string> = {
  transaksi: 'Transaksi',
  penjualan: 'Penjualan',
  porsi: 'Porsi terjual',
};

/** Grafik per jam, hanya dari jam buka sampai jam tutup yang terlihat di datanya. */
export function hourChart(busy: BusyHours, measure: Measure): ChartData {
  const hours = byHour(busy);
  const shown = busy.peak
    ? Array.from({ length: busy.to - busy.from + 1 }, (_, i) => busy.from + i)
    : [];
  return {
    title: `${TITLES[measure]} per jam`,
    labels: shown.map(hourText),
    series: [
      { name: TITLES[measure], values: shown.map((hour) => hours[hour]) },
    ],
    money: measure === 'penjualan',
  };
}

export function weekdayChart(
  busy: BusyHours,
  range: Range,
  measure: Measure,
): ChartData {
  return {
    title: `Rata-rata ${TITLES[measure].toLowerCase()} per hari`,
    labels: busy.peak ? WEEKDAYS : [],
    series: [
      {
        name: TITLES[measure],
        values: busy.peak ? weekdayAverages(busy, range) : [],
      },
    ],
    money: measure === 'penjualan',
  };
}

const peakTable = (
  title: string,
  label: string,
  amount: string,
  rows: PeakRow[],
): ReportTable => ({
  title,
  columns: [
    { label },
    { label: amount, kind: 'number' },
    { label: 'Jam teramai' },
    { label: 'Hari teramai' },
    { label: 'Di jam itu', kind: 'percent' },
  ],
  rows: rows.map((row) => [
    row.name,
    row.total,
    hourSpan(row.hour),
    WEEKDAYS[row.day],
    row.hourShare,
  ]),
  empty: 'Belum ada penjualan.',
});

export function timeReport(
  head: Pick<ReportDoc, 'place'> & Range,
  sales: ReportSale[],
  items: ReportItem[],
  outletName: (id: string) => string | undefined,
): {
  doc: ReportDoc;
  products: PeakRow[];
  outlets: PeakRow[];
  parts: PartRow[];
} {
  const paid = sales.filter((sale) => sale.status === 'lunas');
  const busy = busyHours(paid);
  const products = productPeaks(paid, items);
  const outlets = outletPeaks(paid, outletName);
  const parts = dayParts(paid, items);
  const hours = byHour(busy);
  const open = hours.filter(Boolean).length;
  const peakHour = top(hours);
  return {
    products,
    outlets,
    parts,
    doc: {
      title: 'Analisa waktu ramai',
      ...head,
      facts: [
        { label: 'Transaksi', value: paid.length, main: true },
        {
          label: 'Penjualan',
          value: sum(paid.map((sale) => sale.total)),
          money: true,
          main: true,
        },
        {
          label: 'Transaksi per hari',
          value: round1(paid.length / daysIn(head)),
        },
        {
          label: 'Transaksi per jam buka',
          value: open ? round1(paid.length / (open * daysIn(head))) : 0,
        },
        {
          label: 'Transaksi di jam teramai',
          value: peakHour === null ? 0 : hours[peakHour],
        },
        { label: 'Jam yang ada penjualan', value: open },
      ],
      charts: busy.peak
        ? [hourChart(busy, 'transaksi'), weekdayChart(busy, head, 'transaksi')]
        : [],
      tables: [
        {
          title: 'Bagian hari',
          columns: [
            { label: 'Waktu' },
            { label: 'Transaksi', kind: 'number' },
            { label: 'Penjualan', kind: 'money' },
            { label: 'Paling dicari' },
          ],
          rows: parts
            .filter((part) => part.count)
            .map((part) => [part.name, part.count, part.total, part.best]),
          empty: 'Belum ada penjualan.',
        },
        peakTable('Waktu teramai tiap menu', 'Menu', 'Terjual', products),
        ...(outlets.length > 1
          ? [
              peakTable(
                'Waktu teramai tiap outlet',
                'Outlet',
                'Transaksi',
                outlets,
              ),
            ]
          : []),
      ],
    },
  };
}

/** Saran singkat yang langsung bisa dikerjakan. Kosong bila datanya belum cukup untuk menyimpulkan apa pun. */
export function timeNotes(
  busy: BusyHours,
  range: Range,
  products: PeakRow[],
): string[] {
  const hours = byHour(busy);
  const total = sum(hours);
  const hour = top(hours);
  if (hour === null || total < 10) return [];
  const notes = [
    `Jam ${hourSpan(hour)} menampung ${share(hours[hour], total).toLocaleString('id-ID')}% transaksi. Siapkan stok dan kasir sebelum jam itu.`,
  ];
  // Hari hanya bisa dibandingkan bila semuanya sudah terlewati minimal sekali.
  if (daysIn(range) >= 7) {
    const days = weekdayAverages(busy, range);
    const best = top(days)!;
    const worst = days.indexOf(Math.min(...days));
    if (days[best] > days[worst])
      notes.push(
        `${WEEKDAYS[best]} paling ramai, rata-rata ${days[best].toLocaleString('id-ID')} transaksi. ${WEEKDAYS[worst]} paling sepi dengan ${days[worst].toLocaleString('id-ID')}, cocok untuk promo.`,
      );
  }
  const sharp = products.find((row) => row.total >= 5 && row.hourShare >= 40);
  if (sharp)
    notes.push(
      `${sharp.name} terutama dicari jam ${hourSpan(sharp.hour)}, ${sharp.hourShare.toLocaleString('id-ID')}% dari porsinya.`,
    );
  return notes;
}
