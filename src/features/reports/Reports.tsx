import { useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  Bike,
  Boxes,
  ChartNoAxesCombined,
  ChevronRight,
  Percent,
  Ticket,
} from 'lucide-react';
import { ReceiptRp } from '@/components/ui/rupiah-icons';
import DonutChart from '@/components/charts/DonutChart';
import ProfitFlow from '@/components/charts/ProfitFlow';
import ShareBar from '@/components/charts/ShareBar';
import TrendChart from '@/components/charts/TrendChart';
import { Segmented } from '@/components/ui/segmented';
import { SectionCard } from '@/components/ui/surface';
import { cashLookup } from '@/data/payment-methods';
import { useStock } from '@/data/stock';
import { useOrderItems, useOrders } from '@/data/use-orders';
import {
  busyHours,
  highlights,
  previousRange,
  salesIn,
} from '@/domain/insight';
import { lowStock } from '@/domain/menu';
import { cashflowChart, profitSteps } from '@/domain/profit';
import {
  daysIn,
  endNoon,
  inRange,
  salesReport,
  startOf,
  stockReport,
  type Range,
  type ReportDoc,
  type ReportItem,
  type ReportSale,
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
import { ChannelReport, PromoReport, TaxReport } from './MoreReports';
import ReportFrame, { type View } from './ReportFrame';
import ReportView from './ReportView';

const TABS = [
  { value: 'sales', label: 'Penjualan', icon: <ReceiptRp /> },
  { value: 'tax', label: 'Pajak', icon: <Percent /> },
  { value: 'online', label: 'Ojek online', icon: <Bike /> },
  { value: 'promo', label: 'Promo', icon: <Ticket /> },
  { value: 'stock', label: 'Stok', icon: <Boxes /> },
] as const;
const VIEWS = [
  { value: 'semua', label: 'Semua' },
  { value: 'kategori', label: 'Kategori' },
  { value: 'menu', label: 'Menu' },
] as const;
type StockMove = Parameters<typeof stockReport>[2][number] & {
  outletId?: string | number;
};

/** Analisa dulu menjadi tab di halaman ini. Tautan lama diarahkan ke halaman barunya. */
const MOVED: Record<string, string> = { menu: 'produk', staff: 'kasir' };

export default function Reports() {
  const [params] = useSearchParams();
  const moved = MOVED[params.get('tab') ?? ''];
  if (moved) return <Navigate to={`/admin/analysis?tab=${moved}`} replace />;
  return (
    <ReportFrame label="Jenis laporan" tabs={TABS}>
      {(tab, view) => {
        switch (tab) {
          case 'tax':
            return <TaxReport {...view} />;
          case 'online':
            return <ChannelReport {...view} />;
          case 'promo':
            return <PromoReport {...view} />;
          case 'stock':
            return <Stock {...view} />;
          default:
            return <Sales {...view} />;
        }
      }}
    </ReportFrame>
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
  const archive = useMemo(
    () => ({ from: earlier.from, to: range.to }),
    [earlier, range],
  );
  const { orders, loading } = useOrders({
    since,
    outletId: outletId || null,
    archive,
  });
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
      spending,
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

  const flow = useMemo(
    () =>
      cashflowChart(
        inside,
        report.spending.filter((row) => inRange(row.date, range)),
        days,
        endNoon(range),
      ),
    [inside, report, range, days],
  );
  const steps = useMemo(() => profitSteps(report.doc), [report]);
  const byOutlet = ranksFrom(report.doc, 'Outlet');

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
      doc={{ ...report.doc, charts: flow ? [chart, flow] : [chart] }}
      old={report.old}
      loading={loading}
      notes={notes}
      charted={['Metode pembayaran', 'Kategori', 'Outlet']}
    >
      <Link
        to="/admin/analysis"
        className="flex min-h-14 items-center gap-3 rounded-2xl border bg-card p-3 pr-4 shadow-card transition-colors hover:bg-accent"
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
        >
          <ChartNoAxesCombined className="size-5" />
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <b className="block font-semibold">Analisa laporan</b>
          <span className="text-muted-foreground">
            Waktu ramai, produk, outlet, dan perputaran stok
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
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
        />
      </SectionCard>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard
          title="Dari penjualan menjadi laba"
          note="Pajak dan biaya layanan tidak ikut dihitung"
        >
          <ProfitFlow
            steps={steps}
            empty="Belum ada penjualan atau pengeluaran."
          />
        </SectionCard>
        <SectionCard title="Metode pembayaran">
          <DonutChart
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
        {byOutlet.length > 1 && (
          <SectionCard title="Perbandingan outlet">
            <ShareBar
              rows={byOutlet}
              label="Penjualan tiap outlet"
              empty="Belum ada penjualan."
            />
          </SectionCard>
        )}
        {flow && (
          <SectionCard
            title={flow.title}
            className={cn(byOutlet.length > 1 && 'lg:col-span-2')}
          >
            <TrendChart chart={flow} loading={loading} />
          </SectionCard>
        )}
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
