import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Boxes,
  ChevronRight,
  Clock,
  FileText,
  History,
  Lightbulb,
  Package,
  PackageX,
  Percent,
  ShoppingCart,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { ReceiptRp } from '@/components/ui/rupiah-icons';
import Delta from '@/components/charts/Delta';
import HourHeatmap from '@/components/charts/HourHeatmap';
import RankList from '@/components/charts/RankList';
import ShareBar from '@/components/charts/ShareBar';
import TrendChart from '@/components/charts/TrendChart';
import { Segmented } from '@/components/ui/segmented';
import { SelectBox } from '@/components/ui/select-box';
import {
  Card,
  SectionCard,
  StatCard,
  StatGrid,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { useModuleAccess } from '@/data/features';
import { useAllOutletProducts } from '@/data/outlet-menu';
import { isCashMethod } from '@/data/payment-methods';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { jakartaDate } from '@/domain/dates';
import {
  busyHours,
  highlights,
  previousRange,
  salesIn,
} from '@/domain/insight';
import { lowStock } from '@/domain/menu';
import { addDays, endNoon, startOf, type Range } from '@/domain/report';
import type { Module } from '@/domain/roles';
import {
  salesChart,
  summarize,
  type Sale,
  type SaleItem,
} from '@/domain/sales';
import {
  useDbQuery,
  type Brand,
  type Category,
  type Outlet,
  type PaymentMethod,
  type Product,
  type Transaction,
} from '@/hooks/db-hooks';
import { useT } from '@/lib/i18n';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import TargetCard from './TargetCard';

const PERIODS = [
  { value: '1', label: 'Hari ini' },
  { value: '7', label: '7 hari' },
  { value: '30', label: '30 hari' },
] as const;
type Period = (typeof PERIODS)[number]['value'];

const QUICK: {
  path: string;
  label: string;
  /** Nama satu kata untuk ponsel. */ short: string;
  icon: typeof Clock;
  modules: Module[];
}[] = [
  {
    path: '/admin/cashier',
    label: 'Kasir',
    short: 'Kasir',
    icon: ShoppingCart,
    modules: ['cashier'],
  },
  {
    path: '/admin/orders',
    label: 'Pesanan Aktif',
    short: 'Pesanan',
    icon: Clock,
    modules: ['activeOrders'],
  },
  {
    path: '/admin/history',
    label: 'Riwayat Transaksi',
    short: 'Riwayat',
    icon: History,
    modules: ['history'],
  },
  {
    path: '/admin/reports',
    label: 'Laporan Bisnis',
    short: 'Laporan',
    icon: FileText,
    modules: ['reports'],
  },
  {
    path: '/admin/products',
    label: 'Daftar Produk',
    short: 'Produk',
    icon: Package,
    modules: ['products'],
  },
  {
    path: '/admin/inventory',
    label: 'Manajemen Stok',
    short: 'Stok',
    icon: Boxes,
    modules: ['stockIn', 'stockOut', 'stockOpname'],
  },
  {
    path: '/admin/expenses',
    label: 'Pengeluaran',
    short: 'Biaya',
    icon: Wallet,
    modules: ['expenses'],
  },
];
const STATUS: Record<string, { label: string; tone: Tone }> = {
  lunas: { label: 'Lunas', tone: 'hijau' },
  batal: { label: 'Dibatalkan', tone: 'merah' },
  'belum lunas': { label: 'Belum dibayar', tone: 'kuning' },
};
const NO_SALES = 'Belum ada penjualan di periode ini.';
const clock = (date: string | Date): string =>
  new Date(date).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
type Voided = Transaction & { voidedBy?: string };

/** Uang dan pesanan dari satu rentang, tanpa rincian menu. */
function totalsOf(sales: Sale[]) {
  const paid = sales.filter((sale) => sale.status === 'lunas');
  const total = paid.reduce((sum, sale) => sum + sale.total, 0);
  return {
    total,
    count: paid.length,
    average: paid.length ? Math.round(total / paid.length) : 0,
    profit: paid.reduce(
      (sum, sale) =>
        sum +
        (Number(sale.profit) || 0) +
        (Number(sale.channelCommission) || 0),
      0,
    ),
    discount: paid.reduce(
      (sum, sale) => sum + (Number(sale.discountAmount) || 0),
      0,
    ),
  };
}

export default function Dashboard() {
  const t = useT();
  const canOpen = useModuleAccess();
  const quick = QUICK.filter((item) => item.modules.some(canOpen));
  const [period, setPeriod] = useState<Period>('1');
  const [scope, setScope] = useState('all');
  const days = Number(period);
  const today = jakartaDate();
  const range = useMemo<Range>(
    () => ({ from: addDays(today, 1 - days), to: today }),
    [today, days],
  );
  const earlier = useMemo(() => previousRange(range), [range]);
  const since = useMemo(() => startOf(earlier.from), [earlier]);

  const brands = useDbQuery<Brand>('brands');
  const outlets = useDbQuery<Outlet>('outlets');
  const products = useDbQuery<Product>('products');
  const categories = useDbQuery<Category>('categories');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const outletProducts = useAllOutletProducts();
  const archive = useMemo(
    () => ({ from: earlier.from, to: range.to }),
    [earlier, range],
  );
  const { orders, loading } = useOrders({ since, archive });

  const chosen = useMemo(
    () =>
      outlets.filter(
        (outlet) =>
          scope === 'all' ||
          scope === `brand:${outlet.brandId}` ||
          scope === `outlet:${outlet.id}`,
      ),
    [outlets, scope],
  );
  const here = useMemo(() => {
    if (scope === 'all') return orders;
    const ids = new Set(chosen.map((outlet) => String(outlet.id)));
    return orders.filter((order) => ids.has(String(order.outletId)));
  }, [orders, chosen, scope]);
  const visible = useMemo(() => salesIn(here, range), [here, range]);
  const before = useMemo(
    () => salesIn(here, earlier) as unknown as Sale[],
    [here, earlier],
  );
  const items = useOrderItems(visible);

  const data = useMemo(() => {
    const byOrder = new Map<string, SaleItem[]>();
    for (const item of items) {
      const key = String(item.transactionId);
      byOrder.set(key, [...(byOrder.get(key) ?? []), item as SaleItem]);
    }
    const categoryName = new Map(
      categories.map((category) => [String(category.id), category.name]),
    );
    const productCategory = new Map(
      products.map((product) => [
        String(product.id),
        categoryName.get(String(product.categoryId)) ?? 'Tanpa kategori',
      ]),
    );
    const byId = new Map(methods.map((method) => [String(method.id), method]));
    return summarize(
      visible as unknown as Sale[],
      (id) => byOrder.get(id) ?? [],
      {
        categoryOf: (id) => productCategory.get(id) ?? 'Tanpa kategori',
        methodName: (id) => byId.get(id)?.name,
        isCash: (id) => isCashMethod(byId.get(id)),
      },
    );
  }, [visible, items, categories, products, methods]);
  const last = useMemo(() => totalsOf(before), [before]);
  const busy = useMemo(
    () => busyHours(visible as unknown as Sale[]),
    [visible],
  );
  const chart = useMemo(
    () => ({
      ...salesChart(visible as unknown as Sale[], days, endNoon(range)),
      before: before.some((sale) => sale.status === 'lunas')
        ? salesChart(before, days, endNoon(earlier)).series[0].values
        : undefined,
    }),
    [visible, before, days, range, earlier],
  );
  const latest = useMemo(
    () =>
      [...visible]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 7),
    [visible],
  );
  const notes = highlights({
    total: data.total,
    before: last.total,
    busy,
    best: data.products[0],
    days,
  });

  const outletRows = useMemo(() => {
    const sold = new Map(data.outlets.map((outlet) => [outlet.key, outlet]));
    return chosen
      .map((outlet) => ({
        ...outlet,
        brand:
          brands.find((brand) => String(brand.id) === String(outlet.brandId))
            ?.name ?? '-',
        total: sold.get(String(outlet.id))?.value ?? 0,
        count: sold.get(String(outlet.id))?.count ?? 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [data, chosen, brands]);
  const low = useMemo(
    () => lowStock(products, outletProducts, outletRows),
    [outletProducts, products, outletRows],
  );
  const places = [
    { value: 'all', label: t('Semua merek & outlet') },
    ...brands.map((brand) => ({
      value: `brand:${brand.id}`,
      label: `${t('Merek')} ${brand.name}`,
    })),
    ...outlets.map((outlet) => ({
      value: `outlet:${outlet.id}`,
      label: outlet.name,
    })),
  ];

  return (
    <div className="space-y-4 pb-10" aria-busy={loading}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Segmented
          label={t('Periode')}
          value={period}
          options={PERIODS.map((item) => ({
            value: item.value,
            label: t(item.label),
          }))}
          onChange={setPeriod}
          fill
          className="sm:w-fit"
        />
        {outlets.length > 1 && (
          <SelectBox
            label={t('Merek atau outlet')}
            value={scope}
            onChange={setScope}
            options={places}
            className="sm:w-64"
          />
        )}
        {loading && (
          <span role="status" className="text-sm text-muted-foreground">
            {t('Memuat data...')}
          </span>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.1fr_2fr]">
        <section
          aria-label={t('Penjualan')}
          className="relative flex min-w-0 flex-col justify-between gap-5 overflow-hidden rounded-2xl brand-surface p-5 shadow-card"
        >
          <span
            aria-hidden="true"
            className="absolute -right-12 -top-16 size-48 rounded-full bg-white/10"
          />
          <div className="relative">
            <p className="flex items-center gap-2 text-sm font-medium text-white/85">
              <Banknote className="size-4" />
              {t('Penjualan')}
            </p>
            <p className="mt-2 break-words text-3xl font-bold leading-none tracking-tight tabular-nums sm:text-4xl">
              {rp(data.total)}
            </p>
          </div>
          <div className="relative w-fit rounded-lg bg-white/95 px-2.5 py-1.5 text-sm text-slate-700 dark:[&_.text-emerald-700]:!text-emerald-700 dark:[&_.text-rose-700]:!text-rose-700">
            <Delta
              now={data.total}
              before={last.total}
              label={t('dari sebelumnya')}
            />
          </div>
        </section>
        <StatGrid className="md:!grid-cols-4 xl:!grid-cols-2 2xl:!grid-cols-4">
          <StatCard
            icon={ReceiptRp}
            label={t('Transaksi')}
            value={data.count.toLocaleString('id-ID')}
            note={<Delta now={data.count} before={last.count} label="" />}
          />
          <StatCard
            icon={TrendingUp}
            tone="hijau"
            label={t('Laba kotor')}
            value={rp(data.profit)}
            note={<Delta now={data.profit} before={last.profit} label="" />}
          />
          <StatCard
            icon={ShoppingCart}
            tone="ungu"
            label={t('Rata-rata per transaksi')}
            value={rp(data.average)}
            note={<Delta now={data.average} before={last.average} label="" />}
          />
          <StatCard
            icon={Percent}
            tone="kuning"
            label={t('Diskon')}
            value={rp(data.discount)}
            note={
              <Delta
                now={data.discount}
                before={last.discount}
                lowerIsBetter
                label=""
              />
            }
          />
        </StatGrid>
      </div>

      <TargetCard outlets={chosen} today={today} />

      {quick.length > 1 && (
        <nav
          aria-label={t('Akses cepat')}
          className={cn(
            'grid gap-2 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none',
            quick.length === 5
              ? 'grid-cols-5'
              : quick.length === 3 || quick.length === 6
                ? 'grid-cols-3'
                : 'grid-cols-4',
          )}
        >
          {quick.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border bg-card px-1 py-3 text-center text-xs font-medium leading-tight shadow-card transition-colors hover:border-primary/50 hover:text-primary"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <item.icon className="size-5" />
              </span>
              <span className="max-w-full truncate sm:hidden">
                {t(item.short)}
              </span>
              <span className="max-sm:hidden">{t(item.label)}</span>
            </Link>
          ))}
        </nav>
      )}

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

      <div className="grid items-start gap-4 xl:grid-cols-[1.9fr_1fr]">
        <SectionCard
          title={t('Grafik penjualan')}
          note={t(days === 1 ? 'Per jam, WIB' : 'Per hari, WIB')}
        >
          <TrendChart key={period} chart={chart} loading={loading} />
        </SectionCard>
        <SectionCard title={t('Metode pembayaran')}>
          <ShareBar
            rows={data.methods}
            label={t('Metode pembayaran')}
            empty={t(NO_SALES)}
          />
        </SectionCard>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SectionCard title={t('Produk terlaris')}>
          <RankList
            rows={data.products}
            format={(row) => `${row.value} ${t('terjual')}`}
            detail={(row) => rp(row.count)}
            empty={t(NO_SALES)}
          />
        </SectionCard>
        <SectionCard title={t('Kategori')}>
          <ShareBar
            rows={data.categories}
            label={t('Kategori')}
            empty={t(NO_SALES)}
          />
        </SectionCard>
        <SectionCard
          title={t('Jam ramai')}
          className="md:col-span-2 xl:col-span-1"
        >
          <HourHeatmap busy={busy} empty={t(NO_SALES)} />
        </SectionCard>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <SectionCard
          title={t('Transaksi terbaru')}
          bodyClassName="px-0 pb-1 sm:px-0 sm:pb-1"
          action={
            canOpen('history') && (
              <Link
                to="/admin/history"
                className="flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary/10"
              >
                {t('Semua')}
                <ChevronRight className="size-4" />
              </Link>
            )
          }
        >
          {latest.length ? (
            <ul className="divide-y border-t">
              {latest.map((order) => {
                const status = STATUS[order.status] ?? STATUS['belum lunas'];
                const body = (
                  <>
                    <span className="w-11 shrink-0 text-sm tabular-nums text-muted-foreground">
                      {clock(order.date)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm font-medium">
                        {[
                          order.queueNumber ?? order.receiptNumber,
                          order.customerName,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </b>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[order.outletName, order.cashierName]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <b
                        className={cn(
                          'text-sm tabular-nums',
                          order.status === 'batal' &&
                            'text-muted-foreground line-through',
                        )}
                      >
                        {rp(order.total)}
                      </b>
                      <StatusPill
                        tone={status.tone}
                        className="h-5 px-2 text-[11px]"
                      >
                        {t(status.label)}
                      </StatusPill>
                    </span>
                  </>
                );
                const row =
                  'flex min-h-16 items-center gap-3 px-4 py-2.5 sm:px-5';
                return (
                  <li key={String(order.id)}>
                    {canOpen('history') ? (
                      <Link
                        to={`/admin/history?cari=${encodeURIComponent(order.receiptNumber)}&dari=${jakartaDate(order.date)}`}
                        className={cn(row, 'hover:bg-accent')}
                      >
                        {body}
                      </Link>
                    ) : (
                      <span className={row}>{body}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 pb-8 pt-5 text-center text-sm text-muted-foreground">
              {t('Belum ada transaksi di periode ini.')}
            </p>
          )}
        </SectionCard>

        <div className="grid items-start gap-4">
          <SectionCard title={t('Performa outlet')}>
            {outletRows.length ? (
              <ul className="-my-2 divide-y">
                {outletRows.map((outlet) => (
                  <li
                    key={outlet.id}
                    className="flex items-center gap-3 py-2.5"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
                    >
                      <Store className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm font-medium">
                        {outlet.name}
                      </b>
                      <span className="block truncate text-xs text-muted-foreground">
                        {outlet.brand}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <b className="block text-sm tabular-nums">
                        {rp(outlet.total)}
                      </b>
                      <span className="text-xs text-muted-foreground">
                        {outlet.count} {t('transaksi')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t('Belum ada outlet.')}{' '}
                <Link to="/admin/outlets" className="text-primary underline">
                  {t('Tambah outlet')}
                </Link>
              </p>
            )}
          </SectionCard>
          <SectionCard title={t('Kasir')}>
            <RankList
              rows={data.cashiers}
              format={(row) => rp(row.value)}
              detail={(row) => `${row.count} ${t('transaksi')}`}
              empty={t(NO_SALES)}
            />
          </SectionCard>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard
          title={t('Stok menipis')}
          note={
            low.length ? `${low.length} ${t('produk perlu diisi')}` : undefined
          }
        >
          {low.length ? (
            <ul className="-my-2 divide-y text-sm">
              {low.slice(0, 8).map((item) => (
                <li key={item.key} className="flex items-center gap-3 py-2.5">
                  <PackageX
                    aria-hidden="true"
                    className={cn(
                      'size-[18px] shrink-0',
                      item.stock > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400',
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-medium">{item.product}</b>
                    <span className="text-xs text-muted-foreground">
                      {item.outlet}
                    </span>
                  </span>
                  <StatusPill tone={item.stock > 0 ? 'kuning' : 'merah'}>
                    {item.stock > 0 ? `${t('Sisa')} ${item.stock}` : t('Habis')}
                  </StatusPill>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('Semua stok di atas batas.')}
            </p>
          )}
        </SectionCard>
        <SectionCard
          title={t('Pembatalan')}
          note={
            data.voids.length
              ? `${data.voids.length} ${t('pesanan')}, ${rp(data.voidTotal)}`
              : undefined
          }
        >
          {data.voids.length ? (
            <ul className="-my-2 divide-y text-sm">
              {(data.voids as unknown as Voided[]).slice(0, 8).map((order) => (
                <li
                  key={String(order.id)}
                  className="flex items-center gap-3 py-2.5"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="size-[18px] shrink-0 text-amber-600 dark:text-amber-400"
                  />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-medium">
                      {order.receiptNumber}
                    </b>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[order.voidedBy, order.voidReason]
                        .filter(Boolean)
                        .join(': ') || order.outletName}
                    </span>
                  </span>
                  <b className="shrink-0 tabular-nums">{rp(order.total)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('Tidak ada pembatalan.')}
            </p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
