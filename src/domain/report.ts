import { channelName } from './channels';
import { jakartaDate } from './dates';
import type { LowStock } from './menu';
import {
  chartOf,
  summarize,
  type ChartData,
  type Rank,
  type Sale,
  type SaleItem,
} from './sales';

/** Bentuk satu laporan. Layar, kertas A4, gambar, dan Excel memakai isi yang sama. */
export type CellKind = 'money' | 'number' | 'percent';
export interface ReportTable {
  title: string;
  columns: { label: string; kind?: CellKind }[];
  rows: (string | number)[][];
  total?: (string | number)[];
  /** Baris jumlah antara yang ditebalkan. */ strong?: number[];
  empty: string;
}
export interface ReportDoc {
  title: string;
  place: string;
  from: string;
  to: string;
  facts: { label: string; value: number; money?: boolean; main?: boolean }[];
  charts?: ChartData[];
  tables: ReportTable[];
}
export interface Range {
  from: string;
  to: string;
}

const DAY = 86_400_000;
const noon = (day: string) => new Date(`${day}T12:00:00+07:00`);
export const startOf = (day: string) => new Date(`${day}T00:00:00+07:00`);
export const addDays = (day: string, n: number) =>
  jakartaDate(noon(day).getTime() + n * DAY);
export const daysIn = ({ from, to }: Range) =>
  Math.round((noon(to).getTime() - noon(from).getTime()) / DAY) + 1;
export const endNoon = (r: Range) => noon(r.to);
export const inRange = (
  date: string | Date | undefined,
  { from, to }: Range,
) => {
  const time = date ? new Date(date).getTime() : NaN;
  if (Number.isNaN(time)) return false;
  const day = jakartaDate(time);
  return day >= from && day <= to;
};
/** Satu bulan penuh sebelum bulan ini, dipakai untuk menyetor pajak. */
function lastMonth(today: string): Range {
  const to = addDays(`${today.slice(0, 8)}01`, -1);
  return { from: `${to.slice(0, 8)}01`, to };
}
/** Rentang siap pakai, dihitung dari tanggal WIB. */
export const presets = (
  today = jakartaDate(),
): { label: string; range: Range }[] => [
  { label: 'Hari ini', range: { from: today, to: today } },
  {
    label: 'Kemarin',
    range: { from: addDays(today, -1), to: addDays(today, -1) },
  },
  { label: '7 hari', range: { from: addDays(today, -6), to: today } },
  { label: '30 hari', range: { from: addDays(today, -29), to: today } },
  { label: 'Bulan ini', range: { from: `${today.slice(0, 8)}01`, to: today } },
  { label: 'Bulan lalu', range: lastMonth(today) },
];

export interface ReportSale extends Sale {
  subtotal: number;
  taxAmount?: number;
  adminFee?: number;
  taxAndService?: number;
  channel?: string | null;
  receiptNumber?: string;
  voidReason?: string;
  voidedBy?: string;
}
export interface ReportItem extends SaleItem {
  transactionId: string | number;
  price: number;
  hpp: number;
  discountAmount?: number;
}
interface Spending {
  amount: number;
  categoryId?: string | number;
  date: string;
}
interface Names {
  outlet: (id: string) => string | undefined;
  category: (productId: string) => string;
  expense: (categoryId: string) => string | undefined;
  method: (id: string) => string | undefined;
  isCash: (id: string) => boolean;
  /** Semua menu yang dijual, supaya yang tidak laku ikut terlihat. */ menu?: {
    id?: string | number;
    name: string;
  }[];
}
export type Head = Pick<ReportDoc, 'place'> & Range;

/** Bagian dari keseluruhan dalam persen, satu angka di belakang koma. */
export const share = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;
export const sum = <T>(rows: T[], pick: (r: T) => number | undefined) =>
  rows.reduce((n, r) => n + (Number(pick(r)) || 0), 0);

export function salesReport(
  head: Head,
  sales: ReportSale[],
  items: ReportItem[],
  spending: Spending[],
  names: Names,
): ReportDoc {
  const shown = sales.filter((s) => inRange(s.date, head));
  const paid = shown.filter((s) => s.status === 'lunas');
  const ids = new Set(paid.map((s) => String(s.id)));
  const byOrder = new Map<string, ReportItem[]>();
  for (const i of items)
    if (ids.has(String(i.transactionId)))
      byOrder.set(String(i.transactionId), [
        ...(byOrder.get(String(i.transactionId)) ?? []),
        i,
      ]);
  const s = summarize(shown, (id) => byOrder.get(id) ?? [], {
    categoryOf: names.category,
    methodName: names.method,
    isCash: names.isCash,
  });

  const goods = new Map<
    string,
    { name: string; qty: number; amount: number; cost: number }
  >();
  for (const i of [...byOrder.values()].flat()) {
    const row = goods.get(String(i.productId)) ?? {
      name: i.productName,
      qty: 0,
      amount: 0,
      cost: 0,
    };
    row.qty += i.quantity;
    row.amount += i.subtotal;
    row.cost += (Number(i.hpp) || 0) * i.quantity;
    goods.set(String(i.productId), row);
  }
  const channels = new Map<
    string,
    { count: number; total: number; fee: number }
  >();
  for (const o of paid) {
    const key = channelName(o.channel) ?? 'Langsung ke outlet';
    const row = channels.get(key) ?? { count: 0, total: 0, fee: 0 };
    row.count++;
    row.total += o.total;
    row.fee += Number(o.channelCommission) || 0;
    channels.set(key, row);
  }
  const costs = new Map<string, number>();
  const spent = spending.filter((e) => inRange(e.date, head));
  for (const e of spent) {
    const name = names.expense(String(e.categoryId ?? '')) ?? 'Lainnya';
    costs.set(name, (costs.get(name) ?? 0) + (Number(e.amount) || 0));
  }

  const fee = s.commission;
  const expenses = sum(spent, (e) => e.amount);
  const ranked = (title: string, label: string, rows: Rank[]): ReportTable => ({
    title,
    columns: [
      { label },
      { label: 'Jumlah', kind: 'number' },
      { label: 'Nilai', kind: 'money' },
      { label: 'Porsi', kind: 'percent' },
    ],
    rows: rows.map((r) => [
      r.label,
      r.count,
      r.value,
      share(
        r.value,
        sum(rows, (x) => x.value),
      ),
    ]),
    empty: 'Belum ada penjualan.',
  });
  const products = [...goods.values()].sort(
    (a, b) => b.qty - a.qty || b.amount - a.amount,
  );
  const sold = {
    qty: sum(products, (p) => p.qty),
    amount: sum(products, (p) => p.amount),
    cost: sum(products, (p) => p.cost),
  };
  const slow = (names.menu ?? [])
    .map((m) => ({
      name: m.name,
      qty: goods.get(String(m.id))?.qty ?? 0,
      amount: goods.get(String(m.id))?.amount ?? 0,
    }))
    .sort(
      (a, b) =>
        a.qty - b.qty || a.amount - b.amount || a.name.localeCompare(b.name),
    )
    .slice(0, 5);
  // Subtotal tersimpan sudah dikurangi potongan per menu, jadi keduanya dikembalikan supaya diskonnya terlihat utuh.
  const itemCut = sum([...byOrder.values()].flat(), (i) => i.discountAmount);
  const gross = sum(paid, (o) => o.subtotal) + itemCut;
  const discount = s.discount + itemCut;
  const net = gross - discount;
  const costRows = [...costs].sort((a, b) => b[1] - a[1]);
  // Pajak dan biaya layanan hanya titipan, jadi tidak ikut dihitung sebagai pendapatan.
  const line = (label: string, value: number) => [
    label,
    value,
    share(value, net),
  ];
  const statement = [
    line('Harga menu terjual', gross),
    line('Diskon', 0 - discount),
    line('Penjualan bersih', net),
    line('Harga modal', s.profit - net),
    line('Laba kotor', s.profit),
    ...(fee ? [line('Komisi ojek online', -fee)] : []),
    ...costRows.map(([name, value]) => line(name, -value)),
  ];
  return {
    title: 'Laporan penjualan',
    ...head,
    facts: [
      { label: 'Penjualan', value: s.total, money: true, main: true },
      {
        label: 'Laba bersih',
        value: s.profit - fee - expenses,
        money: true,
        main: true,
      },
      { label: 'Transaksi', value: s.count },
      { label: 'Menu terjual', value: sum(products, (p) => p.qty) },
      { label: 'Rata-rata per transaksi', value: s.average, money: true },
      { label: 'Harga menu', value: gross, money: true },
      { label: 'Diskon', value: discount, money: true },
      { label: 'Pajak', value: sum(paid, (o) => o.taxAmount), money: true },
      {
        label: 'Biaya layanan',
        value: sum(paid, (o) => o.adminFee ?? o.taxAndService),
        money: true,
      },
      { label: 'Laba kotor', value: s.profit, money: true },
      { label: 'Komisi ojek online', value: fee, money: true },
      { label: 'Pengeluaran', value: expenses, money: true },
      { label: 'Transaksi dibatalkan', value: s.voids.length },
      { label: 'Nilai dibatalkan', value: s.voidTotal, money: true },
    ],
    tables: [
      {
        title: 'Laba rugi',
        columns: [
          { label: 'Keterangan' },
          { label: 'Nilai', kind: 'money' },
          { label: 'Dari penjualan', kind: 'percent' },
        ],
        rows: s.count || expenses ? statement : [],
        strong: [2, 4],
        total: line('Laba bersih', s.profit - fee - expenses),
        empty: 'Belum ada penjualan atau pengeluaran.',
      },
      ranked('Metode pembayaran', 'Metode', s.methods),
      {
        title: 'Asal pesanan',
        columns: [
          { label: 'Asal' },
          { label: 'Jumlah', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Komisi', kind: 'money' },
        ],
        rows: [...channels]
          .sort((a, b) => b[1].total - a[1].total)
          .map(([k, v]) => [k, v.count, v.total, v.fee]),
        empty: 'Belum ada penjualan.',
      },
      {
        title: 'Menu terjual',
        columns: [
          { label: 'Menu' },
          { label: 'Terjual', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Untung', kind: 'money' },
          { label: 'Margin', kind: 'percent' },
        ],
        rows: products.map((p) => [
          p.name,
          p.qty,
          p.amount,
          p.amount - p.cost,
          share(p.amount - p.cost, p.amount),
        ]),
        total: [
          'Jumlah',
          sold.qty,
          sold.amount,
          sold.amount - sold.cost,
          share(sold.amount - sold.cost, sold.amount),
        ],
        empty: 'Belum ada menu terjual.',
      },
      ...(slow.length
        ? [
            {
              title: 'Paling jarang terjual',
              columns: [
                { label: 'Menu' },
                { label: 'Terjual', kind: 'number' as const },
                { label: 'Penjualan', kind: 'money' as const },
              ],
              rows: slow.map((p) => [p.name, p.qty, p.amount]),
              empty: '',
            },
          ]
        : []),
      ranked('Kategori', 'Kategori', s.categories),
      ranked('Kasir', 'Nama', s.cashiers),
      ...(s.outlets.length > 1
        ? [
            ranked(
              'Outlet',
              'Outlet',
              s.outlets.map((o) => ({
                ...o,
                label: names.outlet(o.key) ?? 'Tanpa outlet',
              })),
            ),
          ]
        : []),
      {
        title: 'Pengeluaran',
        columns: [{ label: 'Kategori' }, { label: 'Nilai', kind: 'money' }],
        rows: costRows,
        total: ['Jumlah', expenses],
        empty: 'Tidak ada pengeluaran.',
      },
      {
        title: 'Pembatalan',
        columns: [
          { label: 'Struk' },
          { label: 'Alasan' },
          { label: 'Oleh' },
          { label: 'Nilai', kind: 'money' },
        ],
        rows: (s.voids as ReportSale[]).map((v) => [
          v.receiptNumber ?? '-',
          v.voidReason ?? '-',
          v.voidedBy ?? '-',
          v.total,
        ]),
        empty: 'Tidak ada pembatalan.',
      },
    ],
  };
}

interface StockProduct {
  id?: string | number;
  name: string;
  stock: number;
  hpp: number;
  unit?: string;
}
interface StockRow {
  productId: string | number;
  quantity: number;
  totalPrice?: number;
  reason?: string;
  date: string | Date;
}

export function stockReport(
  head: Head,
  products: StockProduct[],
  ins: StockRow[],
  outs: StockRow[],
  low: LowStock[],
): ReportDoc {
  const came = ins.filter((r) => inRange(r.date, head));
  const left = outs.filter((r) => inRange(r.date, head));
  const qty = (rows: StockRow[], id: unknown) =>
    sum(
      rows.filter((r) => String(r.productId) === String(id)),
      (r) => r.quantity,
    );
  const reasons = new Map<string, number>();
  for (const r of left) {
    const name = r.reason?.trim() || 'Lainnya';
    reasons.set(name, (reasons.get(name) ?? 0) + r.quantity);
  }
  const moves = [
    ...came.map((r) => ({ name: 'Masuk', date: r.date, value: r.quantity })),
    ...left.map((r) => ({ name: 'Keluar', date: r.date, value: r.quantity })),
  ];
  const value = (p: StockProduct) =>
    Math.max(0, p.stock) * (Number(p.hpp) || 0);
  return {
    title: 'Laporan stok',
    ...head,
    charts: [
      chartOf(
        daysIn(head) === 1 ? 'Arus stok per jam' : 'Arus stok per hari',
        moves,
        ['Masuk', 'Keluar'],
        (m) => m,
        daysIn(head),
        endNoon(head),
      ),
    ],
    facts: [
      {
        label: 'Nilai stok sekarang',
        value: sum(products, value),
        money: true,
        main: true,
      },
      {
        label: 'Belanja stok',
        value: sum(came, (r) => r.totalPrice),
        money: true,
        main: true,
      },
      { label: 'Barang masuk', value: sum(came, (r) => r.quantity) },
      { label: 'Barang keluar', value: sum(left, (r) => r.quantity) },
      { label: 'Stok menipis', value: low.filter((p) => p.stock > 0).length },
      { label: 'Stok habis', value: low.filter((p) => p.stock <= 0).length },
    ],
    tables: [
      {
        title: 'Perlu diisi',
        columns: [
          { label: 'Barang' },
          { label: 'Outlet' },
          { label: 'Sisa', kind: 'number' },
          { label: 'Satuan' },
        ],
        rows: low.map((p) => [p.product, p.outlet, p.stock, p.unit]),
        empty: 'Semua stok di atas batas.',
      },
      {
        title: 'Alasan barang keluar',
        columns: [{ label: 'Alasan' }, { label: 'Jumlah', kind: 'number' }],
        rows: [...reasons].sort((a, b) => b[1] - a[1]),
        empty: 'Tidak ada barang keluar.',
      },
      {
        title: 'Semua barang',
        columns: [
          { label: 'Barang' },
          { label: 'Masuk', kind: 'number' },
          { label: 'Keluar', kind: 'number' },
          { label: 'Sisa', kind: 'number' },
          { label: 'Nilai', kind: 'money' },
        ],
        rows: [...products]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => [
            p.name,
            qty(came, p.id),
            qty(left, p.id),
            p.stock,
            value(p),
          ]),
        total: [
          'Jumlah',
          sum(came, (r) => r.quantity),
          sum(left, (r) => r.quantity),
          sum(products, (p) => p.stock),
          sum(products, value),
        ],
        empty: 'Belum ada barang yang stoknya dihitung.',
      },
    ],
  };
}
