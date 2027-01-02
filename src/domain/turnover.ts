/** Perputaran stok: seberapa cepat barang berubah menjadi penjualan, dan berapa modal yang diam di rak. */
import { activeDays } from './restock';
import {
  daysIn,
  inRange,
  type Range,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
} from './report';

export type Pace = 'cepat' | 'normal' | 'lambat' | 'diam' | 'habis';

/** Cukup untuk sekian hari. Batas ini wajar untuk makanan dan minuman yang mudah basi. */
const FAST_DAYS = 7;
const SLOW_DAYS = 30;

export const PACES: {
  id: Pace;
  label: string;
  meaning: string;
  advice: string;
}[] = [
  {
    id: 'cepat',
    label: 'Cepat',
    meaning: `Sisa stok habis dalam ${FAST_DAYS} hari`,
    advice: 'Belanja lebih sering atau lebih banyak supaya tidak kehabisan.',
  },
  {
    id: 'normal',
    label: 'Normal',
    meaning: `Cukup untuk ${FAST_DAYS + 1} sampai ${SLOW_DAYS} hari`,
    advice: 'Jumlah belanjanya sudah pas.',
  },
  {
    id: 'lambat',
    label: 'Lambat',
    meaning: `Cukup untuk lebih dari ${SLOW_DAYS} hari`,
    advice: 'Kurangi belanja berikutnya, atau dorong lewat paket dan voucher.',
  },
  {
    id: 'diam',
    label: 'Tidak bergerak',
    meaning: 'Ada stok, tidak ada yang terjual',
    advice: 'Periksa tanggal kedaluwarsanya, lalu habiskan atau berhenti beli.',
  },
  {
    id: 'habis',
    label: 'Habis',
    meaning: 'Tidak ada sisa',
    advice: 'Isi lagi bila masih dijual.',
  },
];

export interface StockItem {
  id?: string | number;
  name: string;
  stock: number;
  hpp: number;
  unit?: string;
  trackStock?: boolean;
}
interface Move {
  productId: string | number;
  quantity: number;
  date: string | Date;
}

export interface TurnoverRow {
  id: string;
  name: string;
  unit: string;
  /** Porsi dari pesanan lunas di dalam periode. */
  sold: number;
  start: number;
  end: number;
  average: number;
  /** Berapa kali rata-rata stok terjual habis selama periode. Null bila tidak pernah ada stok. */
  turns: number | null;
  /** Perkiraan hari sampai sisa sekarang habis. Null bila tidak ada penjualan. */
  daysLeft: number | null;
  stock: number;
  hpp: number;
  /** Modal di dalam sisa stok sekarang. */
  value: number;
  /** Modal dari yang terjual. */
  cost: number;
  pace: Pace;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

function paceOf(stock: number, sold: number, daysLeft: number | null): Pace {
  if (stock <= 0) return 'habis';
  if (!sold || daysLeft === null) return 'diam';
  if (daysLeft <= FAST_DAYS) return 'cepat';
  return daysLeft <= SLOW_DAYS ? 'normal' : 'lambat';
}

const SLOWEST_FIRST: Record<Pace, number> = {
  diam: 0,
  lambat: 1,
  habis: 2,
  cepat: 3,
  normal: 4,
};

/**
 * Stok awal dan akhir periode dihitung mundur dari sisa sekarang, karena Moora tidak memotret stok tiap hari.
 * `sales` dan `moves` karena itu harus mencakup awal periode sampai sekarang, bukan hanya sampai akhir periode.
 */
export function turnoverRows(
  range: Range,
  products: StockItem[],
  sales: ReportSale[],
  items: ReportItem[],
  ins: Move[],
  outs: Move[],
): TurnoverRow[] {
  const orders = new Map(sales.map((sale) => [String(sale.id), sale]));
  const ending = new Date(`${range.to}T23:59:59.999+07:00`).getTime();
  const after = (date: string | Date) => new Date(date).getTime() > ending;
  /** Perubahan stok per barang: di dalam periode, dan sesudahnya. */
  const flow = new Map<string, { inside: number; later: number }>();
  const sold = new Map<string, number>();
  const shift = (id: string, date: string | Date, amount: number) => {
    const row = flow.get(id) ?? { inside: 0, later: 0 };
    if (inRange(date, range)) row.inside += amount;
    else if (after(date)) row.later += amount;
    flow.set(id, row);
  };
  for (const item of items) {
    const sale = orders.get(String(item.transactionId));
    // Pesanan batal sudah mengembalikan stoknya. Yang belum dibayar sudah mengambilnya.
    if (!sale || sale.status === 'batal') continue;
    const id = String(item.productId);
    shift(id, sale.date, -item.quantity);
    if (sale.status === 'lunas' && inRange(sale.date, range))
      sold.set(id, (sold.get(id) ?? 0) + item.quantity);
  }
  for (const row of ins) shift(String(row.productId), row.date, row.quantity);
  for (const row of outs) shift(String(row.productId), row.date, -row.quantity);

  const days = activeDays(
    sales.filter((s) => s.status === 'lunas').map((s) => s.date),
    range,
    daysIn(range),
  );
  return products
    .filter((product) => product.trackStock !== false)
    .map((product) => {
      const id = String(product.id);
      const stock = Number(product.stock) || 0;
      const hpp = Number(product.hpp) || 0;
      const moved = flow.get(id) ?? { inside: 0, later: 0 };
      const end = stock - moved.later;
      const start = end - moved.inside;
      const average = Math.max(0, (Math.max(0, start) + Math.max(0, end)) / 2);
      const amount = sold.get(id) ?? 0;
      const daysLeft = amount
        ? round1((Math.max(0, stock) * days) / amount)
        : null;
      return {
        id,
        name: product.name,
        unit: product.unit?.trim() || 'pcs',
        sold: amount,
        start,
        end,
        average: round1(average),
        turns: average ? round1(amount / average) : null,
        daysLeft,
        stock,
        hpp,
        value: Math.max(0, stock) * hpp,
        cost: amount * hpp,
        pace: paceOf(stock, amount, daysLeft),
      };
    })
    .sort(
      (a, b) =>
        SLOWEST_FIRST[a.pace] - SLOWEST_FIRST[b.pace] ||
        b.value - a.value ||
        a.name.localeCompare(b.name),
    );
}

const sum = (rows: TurnoverRow[], pick: (row: TurnoverRow) => number): number =>
  rows.reduce((total, row) => total + pick(row), 0);

export function turnoverReport(
  head: Pick<ReportDoc, 'place'> & Range,
  rows: TurnoverRow[],
): ReportDoc {
  const cost = sum(rows, (row) => row.cost);
  const average = sum(rows, (row) => row.average * row.hpp);
  const idle = rows.filter((row) => row.pace === 'diam');
  const slow = rows.filter((row) => row.pace === 'lambat');
  const label = new Map(PACES.map((pace) => [pace.id, pace.label]));
  return {
    title: 'Analisa perputaran stok',
    ...head,
    facts: [
      {
        label: 'Modal di stok sekarang',
        value: sum(rows, (row) => row.value),
        money: true,
        main: true,
      },
      {
        label: 'Modal lambat dan tidak bergerak',
        value: sum([...idle, ...slow], (row) => row.value),
        money: true,
        main: true,
      },
      {
        label: 'Perputaran (kali)',
        value: average ? round1(cost / average) : 0,
      },
      { label: 'Modal terjual', value: cost, money: true },
      { label: 'Barang terjual', value: sum(rows, (row) => row.sold) },
      { label: 'Barang tidak bergerak', value: idle.length },
      { label: 'Barang lambat', value: slow.length },
      {
        label: 'Barang habis',
        value: rows.filter((row) => row.pace === 'habis').length,
      },
    ],
    tables: [
      {
        title: 'Perputaran tiap barang',
        columns: [
          { label: 'Barang' },
          { label: 'Keadaan' },
          { label: 'Terjual', kind: 'number' },
          { label: 'Sisa', kind: 'number' },
          { label: 'Berputar', kind: 'number' },
          { label: 'Cukup (hari)', kind: 'number' },
          { label: 'Modal', kind: 'money' },
        ],
        rows: rows.map((row) => [
          row.name,
          label.get(row.pace) ?? '',
          row.sold,
          row.stock,
          row.turns ?? '-',
          row.daysLeft ?? '-',
          row.value,
        ]),
        total: [
          'Jumlah',
          '',
          sum(rows, (row) => row.sold),
          sum(rows, (row) => row.stock),
          '',
          '',
          sum(rows, (row) => row.value),
        ],
        empty: 'Belum ada barang yang stoknya dihitung.',
      },
    ],
  };
}
