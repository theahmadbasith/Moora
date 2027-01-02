import { CHANNELS, channelName, isChannel, type ChannelId } from './channels';
import { jakartaDate } from './dates';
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

export interface ChannelSale extends ReportSale {
  channelRef?: string | null;
}
const fee = (sale: ReportSale) => Number(sale.channelCommission) || 0;
const day = (key: string) =>
  `${key.slice(8)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;

/** Penjualan lewat ojek online, potongannya, dan uang yang seharusnya dicairkan aplikasi. */
export function channelReport(
  head: Head,
  sales: ChannelSale[],
  items: ReportItem[],
): ReportDoc {
  const paid = sales.filter(
    (sale) => sale.status === 'lunas' && inRange(sale.date, head),
  );
  const online = paid.filter((sale) => isChannel(sale.channel));
  const gross = sum(online, (sale) => sale.total);
  const fees = sum(online, fee);
  const apps = (Object.keys(CHANNELS) as ChannelId[])
    .map((id) => ({
      name: CHANNELS[id].name,
      rows: online.filter((sale) => sale.channel === id),
    }))
    .filter((app) => app.rows.length)
    .sort(
      (a, b) =>
        sum(b.rows, (sale) => sale.total) - sum(a.rows, (sale) => sale.total),
    );
  const totals = (rows: ChannelSale[]): number[] => {
    const total = sum(rows, (sale) => sale.total);
    const cut = sum(rows, fee);
    return [rows.length, total, cut, total - cut];
  };

  const days = new Map<string, ChannelSale[]>();
  for (const sale of online) {
    const key = `${jakartaDate(sale.date)}|${sale.channel}`;
    days.set(key, [...(days.get(key) ?? []), sale]);
  }
  const appOf = new Map(
    online.map((sale) => [String(sale.id), channelName(sale.channel)!]),
  );
  const goods = new Map<
    string,
    { name: string; app: string; qty: number; amount: number }
  >();
  for (const item of items) {
    const app = appOf.get(String(item.transactionId));
    if (!app) continue;
    const key = `${app}|${item.productId}`;
    const row = goods.get(key) ?? {
      name: item.productName,
      app,
      qty: 0,
      amount: 0,
    };
    row.qty += item.quantity;
    row.amount += item.subtotal;
    goods.set(key, row);
  }
  const length = daysIn(head);

  return {
    title: 'Laporan ojek online',
    ...head,
    facts: [
      {
        label: 'Penjualan di aplikasi',
        value: gross,
        money: true,
        main: true,
      },
      {
        label: 'Uang yang diterima',
        value: gross - fees,
        money: true,
        main: true,
      },
      { label: 'Komisi ojek online', value: fees, money: true },
      { label: 'Pesanan', value: online.length },
      {
        label: 'Rata-rata per pesanan',
        value: online.length ? Math.round(gross / online.length) : 0,
        money: true,
      },
      {
        label: 'Untung setelah komisi',
        value: sum(online, (sale) => sale.profit),
        money: true,
      },
    ],
    charts: online.length
      ? [
          {
            ...chartOf(
              length === 1
                ? 'Penjualan aplikasi per jam'
                : 'Penjualan aplikasi per hari',
              online,
              apps.map((app) => app.name),
              (sale) => ({
                name: channelName(sale.channel)!,
                date: sale.date,
                value: sale.total,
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
        title: 'Tiap aplikasi',
        columns: [
          { label: 'Aplikasi' },
          { label: 'Pesanan', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Komisi', kind: 'money' },
          { label: 'Diterima', kind: 'money' },
          { label: 'Dari semua penjualan', kind: 'percent' },
        ],
        rows: apps.map((app) => {
          const numbers = totals(app.rows);
          return [
            app.name,
            ...numbers,
            share(
              numbers[1],
              sum(paid, (sale) => sale.total),
            ),
          ];
        }),
        total: [
          'Jumlah',
          ...totals(online),
          share(
            gross,
            sum(paid, (sale) => sale.total),
          ),
        ],
        empty: 'Belum ada pesanan ojek online.',
      },
      {
        title: 'Pencairan per hari',
        columns: [
          { label: 'Tanggal' },
          { label: 'Aplikasi' },
          { label: 'Pesanan', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Komisi', kind: 'money' },
          { label: 'Diterima', kind: 'money' },
        ],
        rows: [...days]
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([key, rows]) => [
            day(key),
            channelName(rows[0].channel)!,
            ...totals(rows),
          ]),
        empty: 'Belum ada pesanan ojek online.',
      },
      {
        title: 'Menu terlaris di aplikasi',
        columns: [
          { label: 'Menu' },
          { label: 'Aplikasi' },
          { label: 'Terjual', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
        ],
        rows: [...goods.values()]
          .sort((a, b) => b.qty - a.qty || b.amount - a.amount)
          .map((row) => [row.name, row.app, row.qty, row.amount]),
        empty: 'Belum ada menu terjual di aplikasi.',
      },
      {
        title: 'Rincian pesanan',
        columns: [
          { label: 'Tanggal' },
          { label: 'Aplikasi' },
          { label: 'No. pesanan' },
          { label: 'Penjualan', kind: 'money' },
          { label: 'Komisi', kind: 'money' },
          { label: 'Diterima', kind: 'money' },
        ],
        rows: [...online]
          .sort((a, b) => +new Date(b.date) - +new Date(a.date))
          .map((sale) => [
            day(jakartaDate(sale.date)),
            channelName(sale.channel)!,
            sale.channelRef || sale.receiptNumber || '-',
            sale.total,
            fee(sale),
            sale.total - fee(sale),
          ]),
        empty: 'Belum ada pesanan ojek online.',
      },
    ],
  };
}
