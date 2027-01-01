import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, Lightbulb, Receipt, Share2 } from 'lucide-react';
import RangePicker from '@/components/RangePicker';
import Delta from '@/components/charts/Delta';
import HourHeatmap from '@/components/charts/HourHeatmap';
import ShareBar from '@/components/charts/ShareBar';
import TrendChart from '@/components/charts/TrendChart';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, SectionCard } from '@/components/ui/surface';
import { cashLookup } from '@/data/payment-methods';
import { useOutletScope } from '@/data/scope';
import { useStock } from '@/data/stock';
import { useOrderItems, useOrders } from '@/data/use-orders';
import {
  busyHours,
  highlights,
  previousRange,
  salesIn,
} from '@/domain/insight';
import { lowStock } from '@/domain/menu';
import {
  daysIn,
  endNoon,
  presets,
  salesReport,
  startOf,
  stockReport,
  type Range,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
  type ReportTable,
} from '@/domain/report';
import {
  salesChart,
  trendChart,
  type Rank,
  type SaleItem,
} from '@/domain/sales';
import {
  useDbQuery,
  type Category,
  type Expense,
  type ExpenseCategory,
  type Outlet,
  type PaymentMethod,
  type Product,
} from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import ReportDialog from './ReportDialog';
import { cell } from './report-file';

const ROWS = 8;
const TABS = [
  { value: 'sales', label: 'Penjualan', icon: <Receipt /> },
  { value: 'stock', label: 'Stok', icon: <Boxes /> },
] as const;
const VIEWS = [
  { value: 'semua', label: 'Semua' },
  { value: 'kategori', label: 'Kategori' },
  { value: 'menu', label: 'Menu' },
] as const;
/** Angka yang naiknya berarti biaya bertambah. */
const COSTS = new Set([
  'Diskon',
  'Pengeluaran',
  'Komisi ojek online',
  'Transaksi dibatalkan',
  'Nilai dibatalkan',
]);

interface View {
  range: Range;
  outletId: string;
  place: string;
  outlets: Outlet[];
}
type StockMove = Parameters<typeof stockReport>[2][number] & {
  outletId?: string | number;
};

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'stock' ? 'stock' : 'sales';
  const [range, setRange] = useState<Range>(() => presets()[2].range);
  const scope = useOutletScope();
  const [chosen, setChosen] = useState('');
  const outlets = useDbQuery<Outlet>('outlets');
  const outletId = scope ?? chosen;
  const place =
    outlets.find((outlet) => String(outlet.id) === outletId)?.name ??
    'Semua outlet';
  const view: View = { range, outletId, place, outlets };

  return (
    <div className="space-y-4 pb-10">
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Segmented
          as="tab"
          label="Jenis laporan"
          value={tab}
          options={TABS}
          onChange={(value) => setParams({ tab: value }, { replace: true })}
          fill
          className="sm:w-fit"
        />
        {!scope && outlets.length > 1 && (
          <SelectBox
            label="Outlet"
            value={chosen}
            onChange={setChosen}
            options={optionsOf(outlets, 'Semua outlet')}
            className="sm:w-56"
          />
        )}
      </div>
      <RangePicker value={range} onChange={setRange} />
      {tab === 'sales' ? <Sales {...view} /> : <Stock {...view} />}
    </div>
  );
}

const named = (rows: { id?: string | number; name: string }[]) =>
  new Map(rows.map((row) => [String(row.id), row.name]));
/** Baris tabel laporan menjadi peringkat untuk batang porsi. */
const ranksFrom = (doc: ReportDoc, title: string): Rank[] =>
  (doc.tables.find((table) => table.title === title)?.rows ?? []).map(
    (row) => ({
      key: String(row[0]),
      label: String(row[0]),
      count: Number(row[1]),
      value: Number(row[2]),
    }),
  );

function Sales({ range, outletId, place, outlets }: View) {
  const earlier = useMemo(() => previousRange(range), [range]);
  const since = useMemo(() => startOf(earlier.from), [earlier]);
  const { orders, loading } = useOrders({ since, outletId: outletId || null });
  const inside = useMemo(() => salesIn(orders, range), [orders, range]);
  const before = useMemo(() => salesIn(orders, earlier), [orders, earlier]);
  const items = useOrderItems(inside);
  const oldItems = useOrderItems(before);
  const [by, setBy] = useState<(typeof VIEWS)[number]['value']>('semua');
  const products = useDbQuery<Product>('products');
  const { products: menu } = useStock(outletId || undefined);
  const categories = useDbQuery<Category>('categories');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const expenses = useDbQuery<Expense>('expenses');
  const expenseCategories = useDbQuery<ExpenseCategory>('expenseCategories');

  const report = useMemo(() => {
    const [category, outlet, expense, method] = [
      named(categories),
      named(outlets),
      named(expenseCategories),
      named(methods),
    ];
    const categoryOfProduct = new Map(
      products.map((product) => [
        String(product.id),
        category.get(String(product.categoryId)),
      ]),
    );
    const categoryOf = (id: string): string =>
      categoryOfProduct.get(id) ?? 'Tanpa kategori';
    const spending = expenses.filter(
      (row) =>
        !row.isDeleted &&
        (!outletId || String(row.outletId ?? '') === outletId),
    );
    const names = {
      outlet: (id: string) => outlet.get(id),
      category: categoryOf,
      expense: (id: string) => expense.get(id),
      method: (id: string) => method.get(id),
      isCash: cashLookup(methods),
      menu,
    };
    return {
      categoryOf,
      doc: salesReport(
        { place, ...range },
        inside as unknown as ReportSale[],
        items as unknown as ReportItem[],
        spending,
        names,
      ),
      old: salesReport(
        { place, ...earlier },
        before as unknown as ReportSale[],
        oldItems as unknown as ReportItem[],
        spending,
        names,
      ),
    };
  }, [
    inside,
    before,
    items,
    oldItems,
    products,
    menu,
    categories,
    methods,
    expenses,
    expenseCategories,
    outlets,
    outletId,
    place,
    range,
    earlier,
  ]);

  const days = daysIn(range);
  const chart = useMemo(() => {
    if (by === 'semua') {
      const paidBefore = before.some((order) => order.status === 'lunas');
      return {
        ...salesChart(inside, days, endNoon(range)),
        before: paidBefore
          ? salesChart(before, days, endNoon(earlier)).series[0].values
          : undefined,
      };
    }
    const byOrder = new Map<string, SaleItem[]>();
    for (const item of items) {
      const key = String(item.transactionId);
      byOrder.set(key, [...(byOrder.get(key) ?? []), item as SaleItem]);
    }
    const nameOf =
      by === 'menu'
        ? (item: SaleItem) => item.productName
        : (item: SaleItem) => report.categoryOf(String(item.productId));
    return trendChart(
      by === 'menu' ? 'Lima menu teratas' : 'Lima kategori teratas',
      inside,
      (id) => byOrder.get(id) ?? [],
      nameOf,
      days,
      endNoon(range),
    );
  }, [inside, before, items, range, earlier, days, by, report]);

  const busy = useMemo(() => busyHours(inside), [inside]);
  const value = (doc: ReportDoc, label: string): number =>
    doc.facts.find((fact) => fact.label === label)?.value ?? 0;
  const best = report.doc.tables.find((table) => table.title === 'Menu terjual')
    ?.rows[0];
  const notes = highlights({
    total: value(report.doc, 'Penjualan'),
    before: value(report.old, 'Penjualan'),
    busy,
    best: best && { label: String(best[0]), value: Number(best[1]) },
    days,
  });

  return (
    <ReportView
      doc={{ ...report.doc, charts: [chart] }}
      old={report.old}
      loading={loading}
      notes={notes}
      charted={['Metode pembayaran', 'Kategori']}
    >
      <SectionCard
        title={chart.title}
        className="[&>div:first-child]:max-sm:flex-col [&>div:first-child]:max-sm:items-stretch"
        action={
          <Segmented
            label="Isi grafik"
            value={by}
            options={VIEWS}
            onChange={setBy}
            className="shadow-none"
          />
        }
      >
        <TrendChart
          key={`${by}${days === 1}`}
          chart={chart}
          loading={loading}
          start={days === 1 ? 'batang' : 'garis'}
        />
      </SectionCard>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SectionCard title="Metode pembayaran">
          <ShareBar
            rows={ranksFrom(report.doc, 'Metode pembayaran')}
            label="Metode pembayaran"
            empty="Belum ada penjualan."
          />
        </SectionCard>
        <SectionCard title="Kategori">
          <ShareBar
            rows={ranksFrom(report.doc, 'Kategori')}
            label="Kategori"
            empty="Belum ada penjualan."
          />
        </SectionCard>
        <SectionCard title="Jam ramai" className="md:col-span-2 xl:col-span-1">
          <HourHeatmap busy={busy} empty="Belum ada penjualan." />
        </SectionCard>
      </div>
    </ReportView>
  );
}

function Stock({ range, outletId, place, outlets }: View) {
  const { products, rows } = useStock(outletId || undefined);
  const ins = useDbQuery<StockMove>('stockIns');
  const outs = useDbQuery<StockMove>('stockOuts');
  const doc = useMemo(() => {
    const here = (row: StockMove) =>
      !outletId || String(row.outletId ?? '') === outletId;
    const places = outlets.filter(
      (outlet) =>
        outlet.isActive !== false &&
        (!outletId || String(outlet.id) === outletId),
    );
    return stockReport(
      { place, ...range },
      products.filter((product) => product.trackStock !== false),
      ins.filter(here),
      outs.filter(here),
      lowStock(products, rows, places),
    );
  }, [products, rows, outlets, ins, outs, outletId, place, range]);
  const [flow] = doc.charts!;
  return (
    <ReportView doc={doc}>
      <SectionCard title={flow.title}>
        <TrendChart
          chart={flow}
          empty="Tidak ada barang masuk atau keluar di periode ini."
        />
      </SectionCard>
    </ReportView>
  );
}

interface ReportViewProps {
  doc: ReportDoc;
  /** Laporan periode sebelumnya untuk menunjukkan naik turunnya. */
  old?: ReportDoc;
  loading?: boolean;
  notes?: string[];
  /** Tabel yang isinya sudah tampil sebagai grafik di layar. Tetap ikut di cetakan dan Excel. */
  charted?: string[];
  children?: React.ReactNode;
}

function ReportView({
  doc,
  old,
  loading,
  notes = [],
  charted = [],
  children,
}: ReportViewProps) {
  const [open, setOpen] = useState(false);
  const main = doc.facts.filter((fact) => fact.main);
  const rest = doc.facts.filter((fact) => !fact.main);
  const text = (fact: ReportDoc['facts'][number]): string =>
    String(cell(fact.value, fact.money ? 'money' : 'number'));
  const before = (label: string): number | undefined =>
    old?.facts.find((fact) => fact.label === label)?.value;

  return (
    <div className="space-y-4" aria-busy={loading}>
      <dl className="grid gap-3 sm:grid-cols-2">
        {main.map((fact) => (
          <Card key={fact.label} className="p-4 sm:p-5">
            <dt className="text-sm font-medium text-muted-foreground">
              {fact.label}
            </dt>
            <dd
              className={cn(
                'mt-1.5 break-words text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-3xl',
                fact.value < 0 && 'text-destructive',
              )}
            >
              {text(fact)}
            </dd>
            {old && (
              <p className="mt-3 text-sm text-muted-foreground">
                <Delta now={fact.value} before={before(fact.label) ?? 0} />
              </p>
            )}
          </Card>
        ))}
      </dl>
      <Card className="overflow-hidden">
        <dl className="-mb-px -mr-px grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {rest.map((fact) => (
            <div
              key={fact.label}
              className="min-w-0 border-b border-r p-3.5 sm:px-5"
            >
              <dt className="text-[13px] leading-snug text-muted-foreground">
                {fact.label}
              </dt>
              <dd
                className={cn(
                  'mt-0.5 break-words font-semibold tabular-nums',
                  fact.value < 0 && 'text-destructive',
                )}
              >
                {text(fact)}
              </dd>
              {old && (fact.value !== 0 || !!before(fact.label)) && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <Delta
                    now={fact.value}
                    before={before(fact.label) ?? 0}
                    lowerIsBetter={COSTS.has(fact.label)}
                    label=""
                  />
                </p>
              )}
            </div>
          ))}
        </dl>
      </Card>
      <Button
        className="h-12 w-full text-base sm:w-auto sm:px-6"
        disabled={loading}
        onClick={() => setOpen(true)}
      >
        <Share2 />
        Cetak atau bagikan
      </Button>
      {notes.length > 0 && (
        <Card className="flex gap-3 p-4">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300"
          >
            <Lightbulb className="size-[18px]" />
          </span>
          <ul className="min-w-0 flex-1 space-y-1 self-center text-sm leading-relaxed">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Card>
      )}
      {children}
      <div className="gap-4 space-y-4 xl:columns-2 xl:[&>*]:break-inside-avoid">
        {doc.tables
          .filter((table) => !charted.includes(table.title))
          .map((table) => (
            <TableCard key={table.title} table={table} />
          ))}
      </div>
      {open && <ReportDialog doc={doc} onClose={() => setOpen(false)} />}
    </div>
  );
}

function TableCard({ table }: { table: ReportTable }) {
  const [all, setAll] = useState(false);
  const shown = all ? table.rows : table.rows.slice(0, ROWS);
  const row = (
    values: (string | number)[],
    key: React.Key,
    total?: boolean,
  ) => (
    <tr
      key={key}
      className={cn('border-t', total && 'bg-muted/50 font-semibold')}
    >
      {values.map((value, index) => (
        <td
          key={index}
          className={cn(
            'px-2 py-2.5 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5',
            table.columns[index].kind
              ? 'whitespace-nowrap text-right tabular-nums'
              : 'min-w-28',
          )}
        >
          {cell(value, table.columns[index].kind)}
        </td>
      ))}
    </tr>
  );
  return (
    <SectionCard title={table.title} bodyClassName="px-0 pb-0 sm:px-0 sm:pb-0">
      {!table.rows.length ? (
        <p className="px-5 pb-8 pt-4 text-center text-sm text-muted-foreground">
          {table.empty}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                {table.columns.map((column) => (
                  <th
                    key={column.label}
                    className={cn(
                      'whitespace-nowrap px-2 pb-2 font-medium first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5',
                      column.kind ? 'text-right' : 'text-left',
                    )}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((values, index) =>
                row(values, index, table.strong?.includes(index)),
              )}
              {table.total && row(table.total, 'total', true)}
            </tbody>
          </table>
        </div>
      )}
      {table.rows.length > ROWS && (
        <Button
          variant="ghost"
          className="h-12 w-full rounded-none border-t"
          onClick={() => setAll(!all)}
        >
          {all ? 'Tampilkan sedikit' : `Tampilkan semua (${table.rows.length})`}
        </Button>
      )}
    </SectionCard>
  );
}
