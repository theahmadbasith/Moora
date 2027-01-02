/** Perbandingan antar outlet, antar periode, dan antar menu dalam satu pesanan. */
import { change } from './insight';
import { hourSpan, outletPeaks } from './time-analysis';
import type {
  Range,
  ReportDoc,
  ReportItem,
  ReportSale,
  ReportTable,
} from './report';

export interface OutletRow {
  id: string;
  name: string;
  sales: number;
  /** Penjualan periode sebelumnya. */
  before: number;
  orders: number;
  average: number;
  /** Laba setelah harga modal dan komisi ojek online, sebelum pengeluaran. */
  profit: number;
  margin: number;
  voids: number;
  peak: string;
  best: string;
}

const sum = <T>(rows: T[], pick: (row: T) => number): number =>
  rows.reduce((total, row) => total + (Number(pick(row)) || 0), 0);
const paidOnly = (rows: ReportSale[]): ReportSale[] =>
  rows.filter((row) => row.status === 'lunas');

/** Semua outlet aktif ikut ditampilkan, termasuk yang belum menjual apa pun. */
export function outletRows(
  outlets: { id?: string | number; name: string }[],
  sales: ReportSale[],
  old: ReportSale[],
  items: ReportItem[],
): OutletRow[] {
  const peaks = new Map(
    outletPeaks(paidOnly(sales), () => '').map((row) => [row.id, row]),
  );
  const orderOutlet = new Map(
    paidOnly(sales).map((sale) => [
      String(sale.id),
      String(sale.outletId ?? ''),
    ]),
  );
  const menus = new Map<string, Map<string, number>>();
  for (const item of items) {
    const outlet = orderOutlet.get(String(item.transactionId));
    if (outlet === undefined) continue;
    const menu = menus.get(outlet) ?? new Map<string, number>();
    menu.set(
      item.productName,
      (menu.get(item.productName) ?? 0) + item.quantity,
    );
    menus.set(outlet, menu);
  }
  return outlets
    .map((outlet) => {
      const id = String(outlet.id);
      const here = sales.filter((sale) => String(sale.outletId ?? '') === id);
      const paid = paidOnly(here);
      const total = sum(paid, (sale) => sale.total);
      const profit = sum(paid, (sale) => sale.profit);
      const net =
        sum(paid, (sale) => sale.subtotal) -
        sum(paid, (sale) => sale.discountAmount ?? 0);
      const peak = peaks.get(id);
      const [best] = [...(menus.get(id) ?? [])].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      );
      return {
        id,
        name: outlet.name,
        sales: total,
        before: sum(
          paidOnly(old).filter((sale) => String(sale.outletId ?? '') === id),
          (sale) => sale.total,
        ),
        orders: paid.length,
        average: paid.length ? Math.round(total / paid.length) : 0,
        profit,
        margin: net ? Math.round((profit / net) * 1000) / 10 : 0,
        voids: here.filter((sale) => sale.status === 'batal').length,
        peak: peak ? hourSpan(peak.hour) : '-',
        best: best?.[0] ?? '-',
      };
    })
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name));
}

export function outletReport(
  head: Pick<ReportDoc, 'place'> & Range,
  rows: OutletRow[],
): ReportDoc {
  const sales = sum(rows, (row) => row.sales);
  const orders = sum(rows, (row) => row.orders);
  const profit = sum(rows, (row) => row.profit);
  return {
    title: 'Analisa outlet',
    ...head,
    facts: [
      {
        label: 'Penjualan semua outlet',
        value: sales,
        money: true,
        main: true,
      },
      {
        label: 'Laba sebelum pengeluaran',
        value: profit,
        money: true,
        main: true,
      },
      { label: 'Transaksi', value: orders },
      {
        label: 'Rata-rata per outlet',
        value: rows.length ? Math.round(sales / rows.length) : 0,
        money: true,
      },
      {
        label: 'Outlet tanpa penjualan',
        value: rows.filter((row) => !row.orders).length,
      },
      { label: 'Transaksi dibatalkan', value: sum(rows, (row) => row.voids) },
    ],
    tables: [
      {
        title: 'Kinerja tiap outlet',
        columns: [
          { label: 'Outlet' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Transaksi', kind: 'number' },
          { label: 'Rata-rata', kind: 'money' },
          { label: 'Laba', kind: 'money' },
          { label: 'Margin', kind: 'percent' },
        ],
        rows: rows.map((row) => [
          row.name,
          row.sales,
          row.orders,
          row.average,
          row.profit,
          row.margin,
        ]),
        empty: 'Belum ada outlet.',
      },
      {
        title: 'Ciri tiap outlet',
        columns: [
          { label: 'Outlet' },
          { label: 'Jam teramai' },
          { label: 'Menu terlaris' },
          { label: 'Batal', kind: 'number' },
        ],
        rows: rows.map((row) => [row.name, row.peak, row.best, row.voids]),
        empty: 'Belum ada outlet.',
      },
    ],
  };
}

export interface ProductMove {
  id: string;
  name: string;
  now: number;
  before: number;
  /** Selisih porsi. */
  gap: number;
  /** Null bila periode sebelumnya belum terjual sama sekali. */
  percent: number | null;
}

/** Menu yang porsinya berubah dibanding periode sebelumnya, dari perubahan terbesar. */
export function productMoves(
  sales: ReportSale[],
  items: ReportItem[],
  oldSales: ReportSale[],
  oldItems: ReportItem[],
): ProductMove[] {
  const rows = new Map<string, { name: string; now: number; before: number }>();
  const count = (
    orders: ReportSale[],
    lines: ReportItem[],
    field: 'now' | 'before',
  ) => {
    const ids = new Set(paidOnly(orders).map((sale) => String(sale.id)));
    for (const line of lines) {
      if (!ids.has(String(line.transactionId))) continue;
      const id = String(line.productId);
      const row = rows.get(id) ?? { name: line.productName, now: 0, before: 0 };
      row[field] += line.quantity;
      rows.set(id, row);
    }
  };
  count(oldSales, oldItems, 'before');
  count(sales, items, 'now');
  return [...rows]
    .map(([id, row]) => ({
      id,
      ...row,
      gap: row.now - row.before,
      percent: change(row.now, row.before),
    }))
    .filter((row) => row.gap !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.gap) - Math.abs(a.gap) || a.name.localeCompare(b.name),
    );
}

export interface Pair {
  key: string;
  names: [string, string];
  count: number;
  /** Dari pembeli menu yang lebih jarang dipesan, berapa persen ikut membeli pasangannya. */
  percent: number;
}

/** Sekali kebetulan belum menjadi kebiasaan. */
const MIN_TOGETHER = 2;
/** Pesanan rombongan berisi puluhan menu menghasilkan pasangan yang tidak berarti. */
const MAX_LINES = 20;

/** Menu yang sering dipesan bersama, bahan untuk paket atau tawaran kasir. */
export function boughtTogether(
  sales: ReportSale[],
  items: ReportItem[],
  limit = 8,
): Pair[] {
  const ids = new Set(paidOnly(sales).map((sale) => String(sale.id)));
  const baskets = new Map<string, Map<string, string>>();
  for (const item of items) {
    const order = String(item.transactionId);
    if (!ids.has(order)) continue;
    const basket = baskets.get(order) ?? new Map<string, string>();
    basket.set(String(item.productId), item.productName);
    baskets.set(order, basket);
  }
  const alone = new Map<string, number>();
  const pairs = new Map<
    string,
    { a: string; b: string; names: [string, string]; count: number }
  >();
  for (const basket of baskets.values()) {
    const menu = [...basket].sort((x, y) => x[0].localeCompare(y[0]));
    for (const [id] of menu) alone.set(id, (alone.get(id) ?? 0) + 1);
    if (menu.length > MAX_LINES) continue;
    menu.forEach(([a, first], index) => {
      for (const [b, second] of menu.slice(index + 1)) {
        const key = `${a}|${b}`;
        const row = pairs.get(key) ?? {
          a,
          b,
          names: [first, second] as [string, string],
          count: 0,
        };
        row.count += 1;
        pairs.set(key, row);
      }
    });
  }
  return [...pairs]
    .filter(([, row]) => row.count >= MIN_TOGETHER)
    .map(([key, { a, b, names, count }]) => ({
      key,
      names,
      count,
      percent: Math.round(
        (count / Math.min(alone.get(a)!, alone.get(b)!)) * 100,
      ),
    }))
    .sort(
      (x, y) =>
        y.count - x.count ||
        y.percent - x.percent ||
        x.names[0].localeCompare(y.names[0]),
    )
    .slice(0, limit);
}

/** Tabel untuk cetakan dan Excel. Di layar isinya tampil sebagai daftar. */
export const comparisonTables = (
  moves: ProductMove[],
  pairs: Pair[],
): ReportTable[] => [
  {
    title: 'Naik dan turun',
    columns: [
      { label: 'Menu' },
      { label: 'Periode ini', kind: 'number' },
      { label: 'Sebelumnya', kind: 'number' },
      { label: 'Selisih', kind: 'number' },
    ],
    rows: moves.map((row) => [row.name, row.now, row.before, row.gap]),
    empty: 'Tidak ada perubahan dari periode sebelumnya.',
  },
  {
    title: 'Sering dibeli bersama',
    columns: [
      { label: 'Menu' },
      { label: 'Pasangannya' },
      { label: 'Pesanan', kind: 'number' },
    ],
    rows: pairs.map((row) => [...row.names, row.count]),
    empty: 'Belum ada dua menu yang berulang kali dipesan bersama.',
  },
];
