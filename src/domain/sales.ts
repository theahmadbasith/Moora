import { jakartaDate } from './dates';

export interface SaleItem {
  productId: string | number;
  productName: string;
  quantity: number;
  subtotal: number;
}
export interface Sale {
  id?: string | number;
  status: string;
  total: number;
  profit: number;
  date: string | Date;
  discountAmount?: number;
  outletId?: string | number;
  cashierName?: string;
  change?: number;
  closedAt?: string | Date;
  payments?: {
    methodId?: string | number;
    methodName?: string;
    amount: number;
    date?: string | Date;
  }[];
  paymentMethodId?: string | number;
  paymentAmount?: number;
  channelCommission?: number;
}
export interface Rank {
  key: string;
  label: string;
  value: number;
  count: number;
}

const rank = (map: Map<string, Rank>) =>
  [...map.values()].sort(
    (a, b) => b.value - a.value || a.label.localeCompare(b.label),
  );
function add(
  map: Map<string, Rank>,
  key: string,
  label: string,
  value: number,
  count = 1,
) {
  const row = map.get(key) ?? { key, label, value: 0, count: 0 };
  row.value += value;
  row.count += count;
  map.set(key, row);
}

/** Uang yang benar-benar diterima per metode: kembalian dikurangkan dari pembayaran tunai. */
export function receivedByMethod(
  sale: Sale,
  isCash: (methodId: string) => boolean,
): { id: string; name?: string; amount: number; at?: string | Date }[] {
  // Bill yang belum dibayar tidak menerima uang sama sekali.
  const legacy =
    sale.status === 'belum lunas'
      ? []
      : [
          {
            methodId: sale.paymentMethodId,
            methodName: undefined,
            amount: sale.paymentAmount ?? sale.total,
            date: undefined,
          },
        ];
  const rows = (sale.payments?.length ? sale.payments : legacy).map((p) => ({
    id: String(p.methodId ?? ''),
    name: p.methodName,
    amount: Number(p.amount) || 0,
    at: p.date,
  }));
  let change = Number(sale.change) || 0;
  for (const row of [...rows].reverse()) {
    if (!isCash(row.id) || change <= 0) continue;
    const taken = Math.min(change, row.amount);
    row.amount -= taken;
    change -= taken;
  }
  return rows;
}

export function summarize(
  sales: Sale[],
  itemsOf: (id: string) => SaleItem[],
  ref: {
    categoryOf: (productId: string) => string;
    methodName: (id: string) => string | undefined;
    isCash: (id: string) => boolean;
  },
) {
  const paid = sales.filter((s) => s.status === 'lunas');
  const voids = sales.filter((s) => s.status === 'batal');
  const [outlets, methods, categories, products, cashiers] = Array.from(
    { length: 5 },
    () => new Map<string, Rank>(),
  );
  for (const s of paid) {
    add(outlets, String(s.outletId ?? ''), '', s.total);
    add(cashiers, s.cashierName ?? '', s.cashierName || 'Tanpa nama', s.total);
    for (const p of receivedByMethod(s, ref.isCash))
      add(methods, p.id, ref.methodName(p.id) ?? p.name ?? 'Lainnya', p.amount);
    for (const i of itemsOf(String(s.id))) {
      add(products, String(i.productId), i.productName, i.quantity, i.subtotal);
      const category = ref.categoryOf(String(i.productId));
      add(categories, category, category, i.subtotal, i.quantity);
    }
  }
  const total = paid.reduce((n, s) => n + s.total, 0);
  return {
    total,
    count: paid.length,
    average: paid.length ? Math.round(total / paid.length) : 0,
    // Kasir menyimpan laba yang sudah dipotong komisi ojek online, jadi laba kotor menambahkannya kembali.
    profit: paid.reduce(
      (n, s) =>
        n + (Number(s.profit) || 0) + (Number(s.channelCommission) || 0),
      0,
    ),
    commission: paid.reduce(
      (n, s) => n + (Number(s.channelCommission) || 0),
      0,
    ),
    discount: paid.reduce((n, s) => n + (Number(s.discountAmount) || 0), 0),
    voids,
    voidTotal: voids.reduce((n, s) => n + s.total, 0),
    outlets: rank(outlets),
    methods: rank(methods),
    categories: rank(categories),
    products: rank(products),
    cashiers: rank(cashiers),
  };
}

/** Kotak waktu grafik dalam WIB: 24 jam untuk satu hari, selain itu satu kotak per hari. */
function timeSlots(
  days: number,
  now: Date,
): { labels: string[]; at: (date: string | Date) => number } {
  if (days === 1) {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    });
    return {
      labels: Array.from(
        { length: 24 },
        (_, h) => `${String(h).padStart(2, '0')}.00`,
      ),
      at: (date) => Number(hour.format(new Date(date))) % 24,
    };
  }
  const keys = Array.from({ length: days }, (_, i) =>
    jakartaDate(now.getTime() - (days - 1 - i) * 86_400_000),
  );
  const index = new Map(keys.map((k, i) => [k, i]));
  return {
    labels: keys.map((k) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`),
    at: (date) => index.get(jakartaDate(date)) ?? -1,
  };
}

/** Isi satu grafik. Layar dan kertas laporan menggambar data yang sama. */
export interface ChartData {
  title: string;
  labels: string[];
  series: { name: string; values: number[] }[];
  money?: boolean;
  /** Keterangan tambahan per kotak. */ notes?: string[];
  /** Nilai periode sebelumnya di kotak yang sama, untuk grafik dengan satu deret. */ before?: number[];
}

/** Grafik dari baris mana pun. Hari atau jam yang kosong tetap ada dengan nilai nol. */
export function chartOf<T>(
  title: string,
  rows: T[],
  names: string[],
  pick: (row: T) => { name: string; date: string | Date; value: number },
  days: number,
  now = new Date(),
): ChartData {
  const slots = timeSlots(days, now);
  const series = names.map((name) => ({
    name,
    values: slots.labels.map(() => 0),
  }));
  const byName = new Map(series.map((s) => [s.name, s]));
  for (const row of rows) {
    const { name, date, value } = pick(row);
    const at = slots.at(date);
    const target = byName.get(name);
    if (target && at >= 0) target.values[at] += Number(value) || 0;
  }
  return { title, labels: slots.labels, series };
}

export function salesChart(
  sales: Sale[],
  days: number,
  now = new Date(),
): ChartData {
  const paid = sales.filter((s) => s.status === 'lunas');
  const pick = (value: (s: Sale) => number) => (s: Sale) => ({
    name: 'Penjualan',
    date: s.date,
    value: value(s),
  });
  const counts = chartOf(
    '',
    paid,
    ['Penjualan'],
    pick(() => 1),
    days,
    now,
  ).series[0].values;
  return {
    ...chartOf(
      days === 1 ? 'Penjualan per jam' : 'Penjualan per hari',
      paid,
      ['Penjualan'],
      pick((s) => s.total),
      days,
      now,
    ),
    money: true,
    notes: counts.map((n) => `${n} transaksi`),
  };
}

/** Lima kategori atau menu dengan nilai terbesar, dibandingkan dari waktu ke waktu. */
export function trendChart(
  title: string,
  sales: Sale[],
  itemsOf: (id: string) => SaleItem[],
  nameOf: (i: SaleItem) => string,
  days: number,
  now = new Date(),
): ChartData {
  const rows = sales
    .filter((s) => s.status === 'lunas')
    .flatMap((s) =>
      itemsOf(String(s.id)).map((i) => ({
        name: nameOf(i),
        date: s.date,
        value: i.subtotal,
      })),
    );
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.name, (totals.get(r.name) ?? 0) + r.value);
  const top = [...totals]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([name]) => name);
  return { ...chartOf(title, rows, top, (r) => r, days, now), money: true };
}
