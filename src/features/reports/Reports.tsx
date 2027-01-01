import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import SalesChart from '@/components/SalesChart';
import { Button } from '@/components/ui/button';
import { cashLookup } from '@/data/payment-methods';
import { useOutletScope } from '@/data/scope';
import { useStock } from '@/data/stock';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { jakartaDate } from '@/domain/dates';
import { daysIn, endNoon, inRange, presets, salesReport, startOf, stockReport, type Range, type ReportDoc, type ReportItem, type ReportSale, type ReportTable } from '@/domain/report';
import { salesSeries } from '@/domain/sales';
import { useDbQuery, type Category, type Expense, type ExpenseCategory, type Outlet, type PaymentMethod, type Product } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import ReportDialog from './ReportDialog';
import { cell } from './report-file';

const ROWS = 8;

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'stock' ? 'stock' : 'sales';
  const choices = useMemo(() => presets(), []);
  const [range, setRange] = useState<Range>(choices[2].range);
  const scope = useOutletScope();
  const [chosen, setChosen] = useState('');
  const outlets = useDbQuery<Outlet>('outlets');
  const outletId = scope ?? chosen;
  const today = jakartaDate();
  const place = outlets.find(o => String(o.id) === outletId)?.name ?? 'Semua outlet';
  const pick = (part: Partial<Range>) => {
    const next = { ...range, ...part };
    // Tanggal yang terbalik digeser, bukan ditolak.
    if (next.from && next.to) setRange(next.from > next.to ? (part.from ? { from: part.from, to: part.from } : { from: next.to, to: next.to }) : next);
  };
  const view = { range, outletId, place, outlets };
  const button = (on: boolean) => cn('h-10 whitespace-nowrap rounded-lg px-4 text-sm font-medium', on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted');

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Jenis laporan" className="flex rounded-xl border bg-card p-1">{(['sales', 'stock'] as const).map(k => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setParams({ tab: k }, { replace: true })} className={button(tab === k)}>{k === 'sales' ? 'Penjualan' : 'Stok'}</button>)}</div>
        {!scope && outlets.length > 1 && <select aria-label="Outlet" value={chosen} onChange={e => setChosen(e.target.value)} className="h-12 min-w-48 rounded-xl border bg-card px-3 text-sm"><option value="">Semua outlet</option>{outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}</select>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Periode" className="flex max-w-full overflow-x-auto rounded-xl border bg-card p-1">{choices.map(c => <button key={c.label} type="button" aria-pressed={c.range.from === range.from && c.range.to === range.to} onClick={() => setRange(c.range)} className={button(c.range.from === range.from && c.range.to === range.to)}>{c.label}</button>)}</div>
        <div className="flex items-center gap-2 text-sm"><input type="date" aria-label="Dari tanggal" max={today} value={range.from} onChange={e => pick({ from: e.target.value })} className="h-12 rounded-xl border bg-card px-3" />sampai<input type="date" aria-label="Sampai tanggal" max={today} value={range.to} onChange={e => pick({ to: e.target.value })} className="h-12 rounded-xl border bg-card px-3" /></div>
      </div>
      {tab === 'sales' ? <Sales {...view} /> : <Stock {...view} />}
    </div>
  );
}

interface View { range: Range; outletId: string; place: string; outlets: Outlet[] }

function Sales({ range, outletId, place, outlets }: View) {
  const since = useMemo(() => startOf(range.from), [range.from]);
  const { orders, loading } = useOrders({ since, outletId: outletId || null });
  const inside = useMemo(() => orders.filter(o => inRange(o.date, range)), [orders, range]);
  const items = useOrderItems(inside);
  const products = useDbQuery<Product>('products');
  const categories = useDbQuery<Category>('categories');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const expenses = useDbQuery<Expense>('expenses');
  const expenseCategories = useDbQuery<ExpenseCategory>('expenseCategories');
  const doc = useMemo(() => {
    const named = (rows: { id?: string | number; name: string }[]) => new Map(rows.map(r => [String(r.id), r.name]));
    const [category, outlet, expense, method] = [named(categories), named(outlets), named(expenseCategories), named(methods)];
    const of = new Map(products.map(p => [String(p.id), category.get(String(p.categoryId))]));
    return salesReport({ place, ...range }, inside as unknown as ReportSale[], items as unknown as ReportItem[], expenses.filter(e => !e.isDeleted && (!outletId || String(e.outletId ?? '') === outletId)), {
      outlet: id => outlet.get(id), category: id => of.get(id) ?? 'Tanpa kategori', expense: id => expense.get(id), method: id => method.get(id), isCash: cashLookup(methods),
    });
  }, [inside, items, products, categories, methods, expenses, expenseCategories, outlets, outletId, place, range]);
  const series = useMemo(() => salesSeries(inside, daysIn(range), endNoon(range)), [inside, range]);
  return (
    <ReportView doc={doc} loading={loading}>
      <section className="rounded-2xl border bg-card p-4 sm:p-5"><h2 className="mb-4 font-semibold">{range.from === range.to ? 'Penjualan per jam' : 'Penjualan per hari'}</h2><SalesChart series={series} loading={loading} /></section>
    </ReportView>
  );
}

function Stock({ range, outletId, place }: View) {
  const { products } = useStock(outletId || undefined);
  const ins = useDbQuery<any>('stockIns');
  const outs = useDbQuery<any>('stockOuts');
  const doc = useMemo(() => {
    const here = (r: any) => !outletId || String(r.outletId ?? '') === outletId;
    return stockReport({ place, ...range }, products.filter(p => p.trackStock !== false), ins.filter(here), outs.filter(here));
  }, [products, ins, outs, outletId, place, range]);
  return <ReportView doc={doc} />;
}

function ReportView({ doc, loading, children }: { doc: ReportDoc; loading?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4" aria-busy={loading}>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">{doc.facts.map(f => (
        <div key={f.label} className={cn('min-w-0 bg-card p-4', f.main && 'col-span-2')}><dt className="text-sm text-muted-foreground">{f.label}</dt><dd className={cn('mt-1 truncate font-semibold tabular-nums', f.main ? 'text-3xl' : 'text-lg', f.value < 0 && 'text-destructive')}>{cell(f.value, f.money ? 'money' : 'number')}</dd></div>
      ))}</dl>
      <Button className="h-12 w-full text-base sm:w-auto sm:px-6" disabled={loading} onClick={() => setOpen(true)}><Share2 />Cetak atau bagikan</Button>
      {children}
      <div className="grid items-start gap-4 xl:grid-cols-2">{doc.tables.map(t => <TableCard key={t.title} table={t} />)}</div>
      {open && <ReportDialog doc={doc} onClose={() => setOpen(false)} />}
    </div>
  );
}

function TableCard({ table: t }: { table: ReportTable }) {
  const [all, setAll] = useState(false);
  const row = (r: (string | number)[], key: React.Key, total?: boolean) => <tr key={key} className={cn('border-t', total && 'font-semibold')}>{r.map((v, c) => <td key={c} className={cn('py-2.5', c > 0 && 'pl-3', t.columns[c].kind && 'whitespace-nowrap text-right tabular-nums')}>{cell(v, t.columns[c].kind)}</td>)}</tr>;
  return (
    <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-5">
      <h2 className="mb-2 font-semibold">{t.title}</h2>
      {!t.rows.length ? <p className="py-6 text-center text-sm text-muted-foreground">{t.empty}</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-muted-foreground">{t.columns.map((c, i) => <th key={c.label} className={cn('pb-2 font-medium', i > 0 && 'pl-3', c.kind && 'text-right')}>{c.label}</th>)}</tr></thead>
          <tbody>{(all ? t.rows : t.rows.slice(0, ROWS)).map((r, i) => row(r, i))}{t.total && row(t.total, 'total', true)}</tbody>
        </table></div>
      )}
      {t.rows.length > ROWS && <Button variant="ghost" className="mt-2 h-11 w-full" onClick={() => setAll(!all)}>{all ? 'Tampilkan sedikit' : `Tampilkan semua (${t.rows.length})`}</Button>}
    </section>
  );
}
