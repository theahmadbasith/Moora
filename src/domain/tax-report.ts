import { isChannel } from './channels';
import { jakartaDate } from './dates';
import {
  daysIn,
  endNoon,
  inRange,
  sum,
  type Head,
  type ReportDoc,
  type ReportSale,
} from './report';
import { chartOf } from './sales';

export const TAX_NAMES = [
  { value: 'PPN', label: 'PPN' },
  { value: 'PBJT', label: 'PBJT (PB1)' },
  { value: 'Pajak', label: 'Pajak' },
] as const;

/** Dasar pengenaan pajak: harga menu setelah semua potongan, sebelum pajak dan biaya layanan. */
export const taxBase = (sale: ReportSale): number =>
  Math.max(
    0,
    (Number(sale.subtotal) || 0) - (Number(sale.discountAmount) || 0),
  );
const taxOf = (sale: ReportSale): number => Number(sale.taxAmount) || 0;
/** Tarif dihitung dari pesanannya sendiri, jadi perubahan tarif di pengaturan tidak mengubah laporan lama. */
export const taxRateOf = (sale: ReportSale): number => {
  const base = taxBase(sale);
  return base ? Math.round((taxOf(sale) / base) * 1000) / 10 : 0;
};
const MONTHS = 62;

export function taxReport(
  head: Head,
  sales: ReportSale[],
  name: string,
  outletName: (id: string) => string | undefined,
): ReportDoc {
  const paid = sales.filter(
    (sale) => sale.status === 'lunas' && inRange(sale.date, head),
  );
  const taxed = paid.filter((sale) => taxOf(sale) > 0);
  const free = paid.filter((sale) => taxOf(sale) <= 0);
  const length = daysIn(head);
  const byMonth = length > MONTHS;
  const numbers = (rows: ReportSale[]): number[] => {
    const base = sum(rows, taxBase);
    const tax = sum(rows, taxOf);
    return [rows.length, base, tax, base + tax];
  };
  const grouped = (
    keyOf: (sale: ReportSale) => string,
  ): [string, ReportSale[]][] => {
    const groups = new Map<string, ReportSale[]>();
    for (const sale of taxed) {
      const key = keyOf(sale);
      groups.set(key, [...(groups.get(key) ?? []), sale]);
    }
    return [...groups];
  };
  const columns = (label: string) => [
    { label },
    { label: 'Transaksi', kind: 'number' as const },
    { label: 'DPP', kind: 'money' as const },
    { label: name, kind: 'money' as const },
    { label: 'Termasuk pajak', kind: 'money' as const },
  ];
  const empty = `Belum ada penjualan yang dipungut ${name}.`;
  const total = ['Jumlah', ...numbers(taxed)];
  const date = (key: string) => key.split('-').reverse().join('/');
  const outlets = grouped((sale) => String(sale.outletId ?? ''));
  const online = free.filter((sale) => isChannel(sale.channel));
  const other = free.filter((sale) => !isChannel(sale.channel));

  return {
    title: `Laporan pajak ${name}`,
    ...head,
    facts: [
      {
        label: `${name} terkumpul`,
        value: sum(taxed, taxOf),
        money: true,
        main: true,
      },
      {
        label: 'Dasar pengenaan pajak (DPP)',
        value: sum(taxed, taxBase),
        money: true,
        main: true,
      },
      { label: 'Transaksi kena pajak', value: taxed.length },
      {
        label: 'Penjualan termasuk pajak',
        value: numbers(taxed)[3],
        money: true,
      },
      { label: 'Transaksi tanpa pajak', value: free.length },
      {
        label: 'Penjualan tanpa pajak',
        value: sum(free, taxBase),
        money: true,
      },
    ],
    charts: taxed.length
      ? [
          {
            ...chartOf(
              length === 1 ? `${name} per jam` : `${name} per hari`,
              taxed,
              [name],
              (sale) => ({ name, date: sale.date, value: taxOf(sale) }),
              length,
              endNoon(head),
            ),
            money: true,
          },
        ]
      : [],
    tables: [
      {
        title: 'Ringkasan tarif',
        columns: columns('Tarif'),
        rows: grouped((sale) => String(taxRateOf(sale)))
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([rate, rows]) => [
            `${name} ${Number(rate).toLocaleString('id-ID')}%`,
            ...numbers(rows),
          ]),
        total,
        empty,
      },
      {
        title: byMonth ? 'Pajak per bulan' : 'Pajak per hari',
        columns: columns(byMonth ? 'Bulan' : 'Tanggal'),
        rows: grouped((sale) =>
          jakartaDate(sale.date).slice(0, byMonth ? 7 : 10),
        )
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([key, rows]) => [date(key), ...numbers(rows)]),
        total,
        empty,
      },
      ...(outlets.length > 1
        ? [
            {
              title: 'Pajak tiap outlet',
              columns: columns('Outlet'),
              rows: outlets
                .map(([id, rows]) => [
                  outletName(id) ?? 'Tanpa outlet',
                  ...numbers(rows),
                ])
                .sort((a, b) => Number(b[3]) - Number(a[3])),
              total,
              empty,
            },
          ]
        : []),
      {
        title: 'Penjualan tanpa pajak',
        columns: [
          { label: 'Asal' },
          { label: 'Transaksi', kind: 'number' },
          { label: 'Penjualan', kind: 'money' },
        ],
        rows: [
          { label: 'Ojek online', rows: online },
          { label: 'Langsung dan self order', rows: other },
        ]
          .filter((group) => group.rows.length)
          .map((group) => [
            group.label,
            group.rows.length,
            sum(group.rows, taxBase),
          ]),
        empty: 'Semua penjualan dipungut pajak.',
      },
      {
        title: 'Rincian transaksi',
        columns: [
          { label: 'Nomor' },
          { label: 'Tanggal' },
          { label: 'Tarif', kind: 'percent' },
          { label: 'DPP', kind: 'money' },
          { label: name, kind: 'money' },
          { label: 'Termasuk pajak', kind: 'money' },
        ],
        rows: [...taxed]
          .sort((a, b) => +new Date(b.date) - +new Date(a.date))
          .map((sale) => [
            sale.receiptNumber ?? '-',
            date(jakartaDate(sale.date)),
            taxRateOf(sale),
            taxBase(sale),
            taxOf(sale),
            taxBase(sale) + taxOf(sale),
          ]),
        empty,
      },
    ],
  };
}
