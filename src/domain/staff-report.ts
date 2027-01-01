import {
  inRange,
  type Range,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
} from './report';

/** Shift yang sudah ditutup, dipakai untuk mencocokkan uang laci tiap kasir. */
export interface StaffShift {
  status: string;
  openedAt: string;
  closedAt?: string;
  openedBy?: string;
  closedBy?: string;
  outletName?: string;
  expectedCash?: number;
  countedCash?: number;
}

export interface StaffRow {
  name: string;
  orders: number;
  sales: number;
  average: number;
  items: number;
  /** Porsi per pesanan, tanda kasir menawarkan tambahan. */
  perOrder: number;
  discount: number;
  voids: number;
  voidTotal: number;
  days: number;
}

export interface CashGap {
  name: string;
  outlet: string;
  closedAt: string;
  gap: number;
}

type StaffSale = ReportSale & { source?: string | null };

const WEB = 'Self order';
const NO_NAME = 'Tanpa nama';
const jakartaDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta',
});

const nameOf = (sale: StaffSale): string =>
  sale.cashierName?.trim() || (sale.source === 'self_order' ? WEB : NO_NAME);

/** Pembatalan dicatat atas nama yang membatalkan, bukan yang membuat pesanannya. */
const voiderOf = (sale: StaffSale): string =>
  sale.voidedBy?.trim() || nameOf(sale);

export function staffRows(sales: StaffSale[], items: ReportItem[]): StaffRow[] {
  const portions = new Map<string, number>();
  for (const item of items) {
    const id = String(item.transactionId);
    portions.set(id, (portions.get(id) ?? 0) + item.quantity);
  }
  const people = new Map<string, StaffRow & { seen: Set<string> }>();
  const person = (name: string) => {
    const known = people.get(name);
    if (known) return known;
    const fresh = {
      name,
      orders: 0,
      sales: 0,
      average: 0,
      items: 0,
      perOrder: 0,
      discount: 0,
      voids: 0,
      voidTotal: 0,
      days: 0,
      seen: new Set<string>(),
    };
    people.set(name, fresh);
    return fresh;
  };
  for (const sale of sales) {
    if (sale.status === 'batal') {
      const row = person(voiderOf(sale));
      row.voids += 1;
      row.voidTotal += sale.total;
      continue;
    }
    if (sale.status !== 'lunas') continue;
    const row = person(nameOf(sale));
    row.orders += 1;
    row.sales += sale.total;
    row.discount += Number(sale.discountAmount) || 0;
    row.items += portions.get(String(sale.id)) ?? 0;
    row.seen.add(jakartaDay.format(new Date(sale.date)));
  }
  return [...people.values()]
    .map(({ seen, ...row }) => ({
      ...row,
      days: seen.size,
      average: row.orders ? Math.round(row.sales / row.orders) : 0,
      perOrder: row.orders ? Math.round((row.items / row.orders) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name));
}

/** Selisih uang laci per shift. Yang pas tidak disebut karena tidak perlu ditindaklanjuti. */
export function cashGaps(shifts: StaffShift[], range: Range): CashGap[] {
  return shifts
    .filter(
      (shift) =>
        shift.status === 'closed' &&
        shift.expectedCash !== undefined &&
        shift.countedCash !== undefined &&
        inRange(shift.closedAt, range),
    )
    .map((shift) => ({
      name: shift.closedBy?.trim() || shift.openedBy?.trim() || NO_NAME,
      outlet: shift.outletName ?? '-',
      closedAt: shift.closedAt!,
      gap: shift.countedCash! - shift.expectedCash!,
    }))
    .filter((shift) => shift.gap !== 0)
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt));
}

const time = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function staffReport(
  head: Pick<ReportDoc, 'place'> & Range,
  sales: StaffSale[],
  items: ReportItem[],
  shifts: StaffShift[],
): { doc: ReportDoc; rows: StaffRow[] } {
  const rows = staffRows(
    sales.filter((sale) => inRange(sale.date, head)),
    items,
  );
  const gaps = cashGaps(shifts, head);
  const total = (pick: (row: StaffRow) => number): number =>
    rows.reduce((sum, row) => sum + pick(row), 0);
  const orders = total((row) => row.orders);
  const sold = total((row) => row.sales);
  const short = gaps.filter((gap) => gap.gap < 0);
  return {
    rows,
    doc: {
      title: 'Kinerja kasir',
      ...head,
      facts: [
        { label: 'Penjualan', value: sold, money: true, main: true },
        { label: 'Transaksi', value: orders, main: true },
        {
          label: 'Rata-rata per transaksi',
          value: orders ? Math.round(sold / orders) : 0,
          money: true,
        },
        {
          label: 'Diskon',
          value: total((row) => row.discount),
          money: true,
        },
        {
          label: 'Transaksi dibatalkan',
          value: total((row) => row.voids),
        },
        {
          label: 'Uang laci kurang',
          value: short.reduce((sum, gap) => sum - gap.gap, 0),
          money: true,
        },
      ],
      tables: [
        {
          title: 'Penjualan per kasir',
          columns: [
            { label: 'Nama' },
            { label: 'Transaksi', kind: 'number' },
            { label: 'Penjualan', kind: 'money' },
            { label: 'Rata-rata', kind: 'money' },
            { label: 'Porsi per pesanan', kind: 'number' },
            { label: 'Hari masuk', kind: 'number' },
          ],
          rows: rows
            .filter((row) => row.orders)
            .map((row) => [
              row.name,
              row.orders,
              row.sales,
              row.average,
              row.perOrder,
              row.days,
            ]),
          empty: 'Belum ada penjualan.',
        },
        {
          title: 'Diskon dan pembatalan',
          columns: [
            { label: 'Nama' },
            { label: 'Diskon', kind: 'money' },
            { label: 'Dibatalkan', kind: 'number' },
            { label: 'Nilai dibatalkan', kind: 'money' },
          ],
          rows: rows
            .filter((row) => row.discount || row.voids)
            .map((row) => [row.name, row.discount, row.voids, row.voidTotal]),
          empty: 'Tidak ada diskon atau pembatalan.',
        },
        {
          title: 'Selisih uang laci',
          columns: [
            { label: 'Ditutup oleh' },
            { label: 'Waktu' },
            { label: 'Outlet' },
            { label: 'Selisih', kind: 'money' },
          ],
          rows: gaps.map((gap) => [
            gap.name,
            time.format(new Date(gap.closedAt)),
            gap.outlet,
            gap.gap,
          ]),
          empty: 'Semua shift yang ditutup uangnya pas.',
        },
      ],
    },
  };
}
