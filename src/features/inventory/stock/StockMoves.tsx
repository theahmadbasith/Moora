import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { removeStock } from '@/data/stock';
import { useDbTable, useDbQuery, type Outlet, type Product, type Supplier } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import StockForm, { REASONS } from './StockForm';

interface Move { id: string; productId: string; outletId?: string | null; supplierId?: string; quantity: number; buyPrice?: number; totalPrice?: number; reason?: string; notes?: string; date: string; by?: string; stockPlace?: 'outlet' | 'catalog' }
const STEP = 50;
const day = (v: string) => new Date(v).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const clock = (v: string) => new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Riwayat stok masuk atau keluar. */
export default function StockMoves({ kind }: { kind: 'in' | 'out' }) {
  const incoming = kind === 'in';
  const { rows, loading } = useDbTable<Move>(incoming ? 'stockIns' : 'stockOuts');
  const names = useNames();
  const { canEdit } = usePermissions();
  const editable = canEdit(incoming ? 'stockIn' : 'stockOut');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [outletId, setOutletId] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [removing, setRemoving] = useState<Move | null>(null);

  const list = useMemo(() => {
    const word = text.trim().toLowerCase();
    return rows.filter(m => (!outletId || String(m.outletId) === outletId) && (!group || String(incoming ? m.supplierId : m.reason) === group)
      && (!word || names.product(m.productId).toLowerCase().includes(word) || m.notes?.toLowerCase().includes(word))).sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, text, group, outletId, names, incoming]);
  const days = useMemo(() => {
    const map = new Map<string, Move[]>();
    for (const m of list.slice(0, limit)) map.set(day(m.date), [...(map.get(day(m.date)) ?? []), m]);
    return [...map];
  }, [list, limit]);

  if (adding) return <StockForm kind={kind} onDone={() => setAdding(false)} />;
  const select = 'h-12 rounded-xl border bg-card px-3 text-sm';
  const remove = async () => {
    const m = removing!;
    setRemoving(null);
    try { await removeStock(kind, m); toast.success('Catatan dihapus dan stok dikembalikan.'); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Cari catatan stok" placeholder="Cari barang atau catatan" className="h-12 bg-card pl-10 text-base" value={text} onChange={e => setText(e.target.value)} /></div>
        {names.outlets.length > 1 && <select aria-label="Saring outlet" className={select} value={outletId} onChange={e => setOutletId(e.target.value)}><option value="">Semua outlet</option>{names.outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}</select>}
        <select aria-label={incoming ? 'Saring supplier' : 'Saring alasan'} className={select} value={group} onChange={e => setGroup(e.target.value)}><option value="">{incoming ? 'Semua supplier' : 'Semua alasan'}</option>{incoming ? names.suppliers.map(s => <option key={String(s.id)} value={String(s.id)}>{s.name}</option>) : REASONS.map(r => <option key={r}>{r}</option>)}</select>
        {editable && <Button className="h-12" onClick={() => setAdding(true)}><Plus />{incoming ? 'Stok masuk' : 'Stok keluar'}</Button>}
      </div>
      {loading ? <div aria-label="Memuat catatan stok" className="h-60 animate-pulse rounded-2xl bg-muted" /> : !list.length ? (
        <p className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">{rows.length ? 'Tidak ada catatan yang cocok.' : incoming ? 'Belum ada stok masuk. Catat belanja pertama Anda.' : 'Belum ada stok keluar.'}</p>
      ) : days.map(([label, moves]) => (
        <div key={label}>
          <h3 className="mb-2 flex justify-between px-1 text-sm font-medium text-muted-foreground"><span>{label}</span>{incoming && <span className="tabular-nums">{rp(moves.reduce((n, m) => n + (m.totalPrice ?? 0), 0))}</span>}</h3>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{moves.map(m => (
            <li key={m.id} className="flex items-center gap-3 p-3.5 text-sm">
              <b className={cn('w-16 shrink-0 text-base tabular-nums', incoming ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>{incoming ? '+' : '-'}{m.quantity.toLocaleString('id-ID')}</b>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{names.product(m.productId)}</p>
                <p className="text-muted-foreground">{[clock(m.date), names.outlets.length > 1 && names.outlet(m.outletId), incoming ? names.supplier(m.supplierId) : m.reason, m.by, m.notes].filter(Boolean).join(', ')}</p></div>
              {incoming && !!m.totalPrice && <div className="text-right tabular-nums"><p className="font-semibold">{rp(m.totalPrice)}</p><p className="text-muted-foreground">@ {rp(m.buyPrice)}</p></div>}
              {editable && <Button variant="ghost" className="h-11 w-11 shrink-0 p-0 text-muted-foreground" aria-label={`Hapus catatan ${names.product(m.productId)}`} onClick={() => setRemoving(m)}><Trash2 /></Button>}
            </li>
          ))}</ul>
        </div>
      ))}
      {list.length > limit && <Button variant="outline" className="h-12 w-full" onClick={() => setLimit(limit + STEP)}>Tampilkan lagi</Button>}
      <AlertDialog open={!!removing} onOpenChange={o => !o && setRemoving(null)}>
        <AlertDialogContent className="max-w-sm"><AlertDialogHeader><AlertDialogTitle>Hapus catatan ini?</AlertDialogTitle><AlertDialogDescription>{removing && `Stok ${names.product(removing.productId)} akan ${incoming ? 'berkurang' : 'bertambah'} ${removing.quantity}.${incoming ? ' HPP tidak ikut dihitung ulang.' : ''}`}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => void remove()}>Hapus</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function useNames() {
  const products = useDbQuery<Product>('products');
  const suppliers = useDbQuery<Supplier>('suppliers');
  const outlets = useDbQuery<Outlet>('outlets');
  return useMemo(() => {
    const map = (rows: { id?: string | number; name: string }[]) => new Map(rows.map(r => [String(r.id), r.name]));
    const [p, s, o] = [map(products), map(suppliers), map(outlets)];
    return { outlets, suppliers, product: (id: unknown) => p.get(String(id)) ?? 'Produk terhapus', supplier: (id: unknown) => s.get(String(id)) ?? '', outlet: (id: unknown) => o.get(String(id)) ?? '' };
  }, [products, suppliers, outlets]);
}
