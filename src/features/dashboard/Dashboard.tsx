import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, PackageX } from 'lucide-react';
import { startOfDay, subDays } from 'date-fns';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDbQuery, type Brand, type Category, type Outlet, type PaymentMethod, type Product } from '@/hooks/db-hooks';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { useAllOutletProducts } from '@/data/outlet-menu';
import { salesSeries, summarize, type Rank, type Sale, type SaleItem } from '@/domain/sales';
import { isCashMethod } from '@/data/payment-methods';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const RANGES = [{ days: 1, label: 'Hari ini' }, { days: 7, label: '7 hari' }, { days: 30, label: '30 hari' }];
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));

function Panel({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn('rounded-2xl border bg-card p-4 sm:p-5 shadow-sm min-w-0', className)}>
      <h2 className="font-semibold text-sm">{title}</h2>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Ranking({ rows, format, detail }: { rows: Rank[]; format: (r: Rank) => string; detail?: (r: Rank) => string }) {
  const t = useT();
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{t('Belum ada penjualan di periode ini.')}</p>;
  const max = Math.max(...rows.map(r => r.value), 1);
  return (
    <ol className="space-y-3">
      {rows.slice(0, 6).map(r => (
        <li key={r.key}>
          <div className="flex justify-between gap-3 text-sm"><span className="truncate">{t(r.label)}</span><span className="font-semibold tabular-nums shrink-0">{format(r)}</span></div>
          <div className="mt-1.5 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }} /></div>
          {detail && <p className="mt-1 text-xs text-muted-foreground">{detail(r)}</p>}
        </li>
      ))}
    </ol>
  );
}

export default function Dashboard() {
  const t = useT();
  const [days, setDays] = useState(1);
  const [scope, setScope] = useState('all');
  const since = useMemo(() => startOfDay(subDays(new Date(), days - 1)), [days]);
  const brands = useDbQuery<Brand>('brands');
  const outlets = useDbQuery<Outlet>('outlets');
  const products = useDbQuery<Product>('products');
  const categories = useDbQuery<Category>('categories');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const outletProducts = useAllOutletProducts();
  const { orders, loading } = useOrders({ since });

  const visible = useMemo(() => {
    const ids = scope === 'all' ? null : new Set(scope.startsWith('brand:')
      ? outlets.filter(o => `brand:${o.brandId}` === scope).map(o => String(o.id)) : [scope.slice(7)]);
    // Bill lama yang belum lunas ikut termuat; angka periode hanya memakai yang masuk rentang.
    return orders.filter(o => new Date(o.date) >= since && (!ids || ids.has(String(o.outletId))));
  }, [orders, outlets, scope, since]);
  const items = useOrderItems(visible);

  const data = useMemo(() => {
    const byOrder = new Map<string, SaleItem[]>();
    for (const i of items) { const k = String(i.transactionId); byOrder.set(k, [...(byOrder.get(k) ?? []), i as SaleItem]); }
    const categoryName = new Map(categories.map(c => [String(c.id), c.name]));
    const productCategory = new Map(products.map(p => [String(p.id), categoryName.get(String(p.categoryId)) ?? 'Tanpa kategori']));
    const byId = new Map(methods.map(m => [String(m.id), m]));
    return summarize(visible as unknown as Sale[], id => byOrder.get(id) ?? [], {
      categoryOf: id => productCategory.get(id) ?? 'Tanpa kategori', methodName: id => byId.get(id)?.name, isCash: id => isCashMethod(byId.get(id)),
    });
  }, [visible, items, categories, products, methods]);
  const series = useMemo(() => salesSeries(visible as unknown as Sale[], days), [visible, days]);
  const hasSeries = series.some(p => p.total > 0);

  const outletRows = useMemo(() => {
    const sold = new Map(data.outlets.map(o => [o.key, o]));
    return outlets
      .filter(o => scope === 'all' || scope === `brand:${o.brandId}` || scope === `outlet:${o.id}`)
      .map(o => ({ ...o, brand: brands.find(b => String(b.id) === String(o.brandId))?.name ?? '-', total: sold.get(String(o.id))?.value ?? 0, count: sold.get(String(o.id))?.count ?? 0 }))
      .sort((a, b) => b.total - a.total);
  }, [data, outlets, brands, scope]);
  const lowStock = useMemo(() => {
    const names = new Map(products.filter(p => p.trackStock !== false).map(p => [String(p.id), p.name]));
    const shown = new Map(outletRows.map(o => [String(o.id), o.name]));
    return outletProducts.filter(s => s.isActive && s.stock <= (s.minStock ?? 0) && names.has(String(s.productId)) && shown.has(String(s.outletId)))
      .map(s => ({ key: s.id!, product: names.get(String(s.productId))!, outlet: shown.get(String(s.outletId))!, stock: s.stock }))
      .sort((a, b) => a.stock - b.stock);
  }, [outletProducts, products, outletRows]);

  const tiles = [
    ['Penjualan', rp(data.total)], ['Transaksi', data.count.toLocaleString('id-ID')], ['Rata-rata per transaksi', rp(data.average)],
    ['Laba kotor', rp(data.profit)], ['Diskon', rp(data.discount)],
  ];

  return (
    <div className="space-y-4 pb-24" aria-busy={loading}>
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="flex rounded-xl border bg-card p-1" role="group" aria-label={t('Periode')}>
          {RANGES.map(r => (
            <button key={r.days} onClick={() => setDays(r.days)} aria-pressed={days === r.days}
              className={cn('h-9 flex-1 px-4 rounded-lg text-sm font-medium whitespace-nowrap', days === r.days ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>{t(r.label)}</button>
          ))}
        </div>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="h-11 sm:w-64 bg-card" aria-label={t('Merek atau outlet')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('Semua merek & outlet')}</SelectItem>
            {brands.map(b => <SelectItem key={`b${b.id}`} value={`brand:${b.id}`}>{t('Merek')} {b.name}</SelectItem>)}
            {outlets.map(o => <SelectItem key={`o${o.id}`} value={`outlet:${o.id}`}>{o.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {loading && <span className="text-xs text-muted-foreground">{t('Memuat data...')}</span>}
      </div>

      <dl className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {tiles.map(([label, value], i) => (
          <div key={label} className={cn('rounded-2xl border bg-card p-4 shadow-sm min-w-0', i === 0 && 'col-span-2 lg:col-span-1')}>
            <dt className="text-xs text-muted-foreground">{t(label)}</dt><dd className="mt-1 text-lg sm:text-xl font-bold truncate">{value}</dd>
          </div>
        ))}
      </dl>

      <Panel title={t('Grafik penjualan')} note={t(days === 1 ? 'Per jam, WIB' : 'Per hari, WIB')}>
        {hasSeries ? (
          <>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barCategoryGap={2}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <YAxis tickFormatter={short} tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={({ active, payload }) => active && payload?.length ? (
                    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"><p className="text-muted-foreground">{payload[0].payload.label}</p><p className="font-semibold">{rp(payload[0].payload.total)}</p><p>{payload[0].payload.count} {t('transaksi')}</p></div>) : null} />
                  <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">{t('Lihat sebagai tabel')}</summary>
              <table className="mt-2 w-full"><tbody>{series.filter(p => p.count).map(p => <tr key={p.label} className="border-t"><td className="py-1.5">{p.label}</td><td className="text-right tabular-nums">{rp(p.total)}</td><td className="text-right tabular-nums">{p.count}</td></tr>)}</tbody></table>
            </details>
          </>
        ) : <p className="py-16 text-center text-sm text-muted-foreground">{t(loading ? 'Memuat data...' : 'Belum ada penjualan di periode ini.')}</p>}
      </Panel>

      <Panel title={t('Performa outlet')}>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium">Outlet</th><th className="pb-2 font-medium hidden sm:table-cell">{t('Merek')}</th><th className="pb-2 font-medium text-right">{t('Transaksi')}</th><th className="pb-2 font-medium text-right">{t('Penjualan')}</th></tr></thead>
            <tbody>{outletRows.map(o => <tr key={o.id} className="border-t"><td className="py-2.5 font-medium">{o.name}</td><td className="hidden sm:table-cell text-muted-foreground">{o.brand}</td><td className="text-right tabular-nums">{o.count}</td><td className="text-right tabular-nums font-semibold">{rp(o.total)}</td></tr>)}</tbody>
          </table>
        </div>
        {!outletRows.length && <p className="py-6 text-center text-sm text-muted-foreground">{t('Belum ada outlet.')} <Link to="/admin/outlets" className="text-primary underline">{t('Tambah outlet')}</Link></p>}
      </Panel>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Panel title={t('Produk terlaris')}><Ranking rows={data.products} format={r => `${r.value} ${t('terjual')}`} detail={r => rp(r.count)} /></Panel>
        <Panel title={t('Metode pembayaran')}><Ranking rows={data.methods} format={r => rp(r.value)} detail={r => `${r.count} ${t('pembayaran')}`} /></Panel>
        <Panel title={t('Kategori')}><Ranking rows={data.categories} format={r => rp(r.value)} detail={r => `${r.count} ${t('item')}`} /></Panel>
        <Panel title={t('Kasir')}><Ranking rows={data.cashiers} format={r => rp(r.value)} detail={r => `${r.count} ${t('transaksi')}`} /></Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t('Pembatalan')} note={data.voids.length ? `${data.voids.length} ${t('pesanan')}, ${rp(data.voidTotal)}` : undefined}>
          {data.voids.length ? <ul className="divide-y text-sm">{(data.voids as any[]).slice(0, 8).map(v => (
            <li key={v.id} className="py-2.5 flex gap-3"><AlertTriangle className="size-4 mt-0.5 text-amber-600 shrink-0" /><div className="min-w-0 flex-1"><p className="font-medium truncate">{v.receiptNumber} · {rp(v.total)}</p><p className="text-xs text-muted-foreground">{v.outletName} · {v.voidedBy}: {v.voidReason}</p></div></li>))}</ul>
            : <p className="py-6 text-center text-sm text-muted-foreground">{t('Tidak ada pembatalan.')}</p>}
        </Panel>
        <Panel title={t('Stok menipis')} note={lowStock.length ? `${lowStock.length} ${t('produk perlu diisi')}` : undefined}>
          {lowStock.length ? <ul className="divide-y text-sm">{lowStock.slice(0, 8).map(s => (
            <li key={s.key} className="py-2.5 flex gap-3 items-center"><PackageX className="size-4 text-red-600 shrink-0" /><span className="min-w-0 flex-1"><b className="block font-medium truncate">{s.product}</b><span className="text-xs text-muted-foreground">{s.outlet}</span></span><span className="font-semibold tabular-nums">{t('Sisa')} {s.stock}</span></li>))}</ul>
            : <p className="py-6 text-center text-sm text-muted-foreground">{t('Semua stok di atas batas.')}</p>}
        </Panel>
      </div>
    </div>
  );
}
