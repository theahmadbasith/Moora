import {
  daysIn,
  endNoon,
  inRange,
  share,
  sum,
  type Head,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
} from './report';
import { chartOf } from './sales';

export interface PromoSale extends ReportSale {
  voucherCode?: string | null;
}
export type PromoItem = ReportItem & { discountAmount?: number };
const cutOf = (sale: PromoSale) => Number(sale.discountAmount) || 0;

/** Voucher dan potongan mana yang mendatangkan penjualan, dan berapa biayanya. */
export function promoReport(
  head: Head,
  sales: PromoSale[],
  items: PromoItem[],
): ReportDoc {
  const paid = sales.filter(
    (sale) => sale.status === 'lunas' && inRange(sale.date, head),
  );
  const ids = new Set(paid.map((sale) => String(sale.id)));
  const onItems = new Map<string, number>();
  const goods = new Map<string, { name: string; qty: number; cut: number }>();
  for (const item of items) {
    const id = String(item.transactionId);
    const cut = Number(item.discountAmount) || 0;
    if (!ids.has(id) || cut <= 0) continue;
    onItems.set(id, (onItems.get(id) ?? 0) + cut);
    const row = goods.get(String(item.productId)) ?? {
      name: item.productName,
      qty: 0,
      cut: 0,
    };
    row.qty += item.quantity;
    row.cut += cut;
    goods.set(String(item.productId), row);
  }
  const allCut = (sale: PromoSale) =>
    cutOf(sale) + (onItems.get(String(sale.id)) ?? 0);
  const used = paid.filter((sale) => allCut(sale) > 0);
  const plain = paid.filter((sale) => allCut(sale) <= 0);
  const average = (rows: PromoSale[]) =>
    rows.length ? Math.round(sum(rows, (sale) => sale.total) / rows.length) : 0;

  const vouchers = new Map<string, PromoSale[]>();
  for (const sale of used)
    if (sale.voucherCode)
      vouchers.set(sale.voucherCode, [
        ...(vouchers.get(sale.voucherCode) ?? []),
        sale,
      ]);
  const manual = used.filter((sale) => !sale.voucherCode && cutOf(sale) > 0);
  const length = daysIn(head);
  const given = sum(used, allCut);

  return {
    title: 'Laporan promo',
    ...head,
    facts: [
      { label: 'Potongan diberikan', value: given, money: true, main: true },
      {
        label: 'Penjualan dengan promo',
        value: sum(used, (sale) => sale.total),
        money: true,
        main: true,
      },
      { label: 'Transaksi dengan promo', value: used.length },
      {
        label: 'Voucher dipakai',
        value: sum([...vouchers.values()], (r) => r.length),
      },
      { label: 'Rata-rata dengan promo', value: average(used), money: true },
      { label: 'Rata-rata tanpa promo', value: average(plain), money: true },
    ],
    charts: used.length
      ? [
          {
            ...chartOf(
              length === 1 ? 'Potongan per jam' : 'Potongan per hari',
              used,
              ['Potongan'],
              (sale) => ({
                name: 'Potongan',
                date: sale.date,
                value: allCut(sale),
              }),
              length,
              endNoon(head),
            ),
            money: true,
          },
        ]
      : [],
    tables: [
      {
        title: 'Voucher',
        columns: [
          { label: 'Kode' },
          { label: 'Dipakai', kind: 'number' },
          { label: 'Potongan', kind: 'money' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Untung', kind: 'money' },
        ],
        rows: [...vouchers]
          .map(([code, rows]) => [
            code,
            rows.length,
            sum(rows, cutOf),
            sum(rows, (sale) => sale.total),
            sum(rows, (sale) => sale.profit),
          ])
          .sort((a, b) => Number(b[3]) - Number(a[3])),
        empty: 'Belum ada voucher yang dipakai.',
      },
      {
        title: 'Jenis potongan',
        columns: [
          { label: 'Jenis' },
          { label: 'Transaksi', kind: 'number' },
          { label: 'Potongan', kind: 'money' },
          { label: 'Porsi', kind: 'percent' },
        ],
        rows: [
          {
            label: 'Voucher',
            count: sum([...vouchers.values()], (rows) => rows.length),
            cut: sum([...vouchers.values()].flat(), cutOf),
          },
          {
            label: 'Potongan dari kasir',
            count: manual.length,
            cut: sum(manual, cutOf),
          },
          {
            label: 'Potongan per menu',
            count: onItems.size,
            cut: sum([...onItems.values()], (cut) => cut),
          },
        ]
          .filter((row) => row.count)
          .map((row) => [row.label, row.count, row.cut, share(row.cut, given)]),
        empty: 'Belum ada potongan.',
      },
      {
        title: 'Menu yang dipotong',
        columns: [
          { label: 'Menu' },
          { label: 'Terjual', kind: 'number' },
          { label: 'Potongan', kind: 'money' },
        ],
        rows: [...goods.values()]
          .sort((a, b) => b.cut - a.cut)
          .map((row) => [row.name, row.qty, row.cut]),
        empty: 'Belum ada menu yang dipotong sendiri.',
      },
    ],
  };
}
