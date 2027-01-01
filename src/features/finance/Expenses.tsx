import { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import CategoryManager from '@/components/CategoryManager';
import RangePicker from '@/components/RangePicker';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CASH } from '@/data/payment-methods';
import { useOutletScope } from '@/data/scope';
import { sortCategories } from '@/domain/categories';
import { jakartaDate } from '@/domain/dates';
import { inRange, presets, type Range } from '@/domain/report';
import { dbDelete, dbInsert, dbUpdate, useDbQuery, type Expense, type ExpenseCategory, type Outlet, type PaymentMethod } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';

const FIELD = 'mt-1.5 h-12 w-full rounded-lg border bg-card px-3 text-base';
const PICK = 'h-12 min-w-44 flex-1 rounded-xl border bg-card px-3 text-sm sm:flex-none';

export default function Expenses() {
  const { canEdit } = usePermissions();
  const edit = canEdit('expenses');
  const scope = useOutletScope();
  const all = useDbQuery<Expense>('expenses');
  const rawCategories = useDbQuery<ExpenseCategory>('expenseCategories');
  const categories = useMemo(() => sortCategories(rawCategories), [rawCategories]);
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const outlets = useDbQuery<Outlet>('outlets');
  const [range, setRange] = useState<Range>(() => presets()[3].range);
  const [category, setCategory] = useState('');
  const [outlet, setOutlet] = useState('');
  const [form, setForm] = useState<Expense | 'baru' | null>(null);
  const [remove, setRemove] = useState<Expense | null>(null);
  const [manage, setManage] = useState(false);

  const categoryOf = (e: Expense) => categories.find(c => String(c.id) === String(e.categoryId));
  const list = all.filter(e => !e.isDeleted && inRange(e.date, range) && (!category || String(e.categoryId) === category) && (!outlet || String(e.outletId ?? '') === outlet))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const drop = async () => {
    try { await dbDelete('expenses', remove!.id!); toast.success('Pengeluaran dihapus.'); } catch (e) { toast.error((e as Error).message || 'Pengeluaran gagal dihapus.'); }
  };
  return (
    <div className="space-y-4 pb-10">
      <RangePicker value={range} onChange={setRange} />
      <div className="flex flex-wrap gap-2">
        <select aria-label="Kategori" className={PICK} value={category} onChange={e => setCategory(e.target.value)}><option value="">Semua kategori</option>{categories.map(c => <option key={String(c.id)} value={String(c.id)}>{c.name}</option>)}</select>
        {!scope && outlets.length > 1 && <select aria-label="Outlet" className={PICK} value={outlet} onChange={e => setOutlet(e.target.value)}><option value="">Semua outlet</option>{outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}</select>}
        {edit && <><Button variant="outline" className="h-12 sm:ml-auto" onClick={() => setManage(true)}><Tags />Kategori</Button><Button className="h-12" onClick={() => setForm('baru')}><Plus />Catat pengeluaran</Button></>}
      </div>
      <div className="rounded-2xl border bg-card p-4"><p className="text-sm text-muted-foreground">Total pengeluaran, {list.length} catatan</p><p className="mt-1 text-3xl font-semibold tabular-nums">{rp(list.reduce((n, e) => n + (Number(e.amount) || 0), 0))}</p></div>
      {!list.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">{all.length ? 'Tidak ada pengeluaran di periode atau saringan ini.' : 'Belum ada pengeluaran yang dicatat.'}</p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.map(e => {
          const c = categoryOf(e);
          return <li key={String(e.id)} className="flex flex-wrap items-center gap-3 p-3.5">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl text-xl" style={{ background: `${c?.color ?? '#6B7280'}22` }}>{c?.icon ?? '📦'}</span>
            <div className="min-w-44 flex-1"><p className="font-semibold">{e.title}</p><p className="text-sm text-muted-foreground">{[new Date(`${e.date.slice(0, 10)}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }), c?.name ?? 'Lainnya', methods.find(m => String(m.id) === String(e.paymentMethodId))?.name, outlets.find(o => String(o.id) === String(e.outletId))?.name].filter(Boolean).join(', ')}</p>{e.notes && <p className="text-sm">{e.notes}</p>}</div>
            <b className="tabular-nums">{rp(e.amount)}</b>
            {edit && <div className="flex gap-2"><Button variant="outline" className="size-11 p-0" aria-label={`Ubah ${e.title}`} onClick={() => setForm(e)}><Pencil /></Button><Button variant="outline" className="size-11 p-0 text-destructive" aria-label={`Hapus ${e.title}`} onClick={() => setRemove(e)}><Trash2 /></Button></div>}
          </li>;
        })}</ul>
      )}
      {form && <Form expense={form === 'baru' ? null : form} categories={categories} methods={methods.length ? methods : [CASH]} outlets={outlets} scope={scope} onClose={() => setForm(null)} />}
      {manage && <CategoryManager table="expenseCategories" title="Kategori pengeluaran" note="Dipakai untuk mengelompokkan biaya di laporan." categories={categories} onClose={() => setManage(false)} />}
      <AlertDialog open={!!remove} onOpenChange={on => !on && setRemove(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus {remove?.title}?</AlertDialogTitle><AlertDialogDescription>Pengeluaran {rp(remove?.amount)} tidak lagi dihitung di laporan.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Kembali</AlertDialogCancel><AlertDialogAction onClick={() => void drop()}>Hapus</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface FormProps { expense: Expense | null; categories: ExpenseCategory[]; methods: PaymentMethod[]; outlets: Outlet[]; scope: string | null; onClose: () => void }

function Form({ expense: old, categories, methods, outlets, scope, onClose }: FormProps) {
  const [f, setF] = useState(() => ({
    title: old?.title ?? '', amount: old?.amount ?? 0, date: old?.date.slice(0, 10) ?? jakartaDate(), notes: old?.notes ?? '',
    categoryId: String(old?.categoryId ?? categories[0]?.id ?? ''), paymentMethodId: String(old?.paymentMethodId ?? methods[0].id),
    outletId: String((old ? old.outletId : scope ?? localStorage.getItem('moora_active_outlet_id')) ?? ''),
  }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF({ ...f, ...part });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.amount) return void toast.error('Isi jumlah uangnya.');
    const data = { ...f, title: f.title.trim(), notes: f.notes.trim(), outletId: f.outletId || null };
    setBusy(true);
    try {
      await (old ? dbUpdate('expenses', old.id!, data) : dbInsert('expenses', { ...data, createdAt: new Date().toISOString() }));
      toast.success('Pengeluaran disimpan.');
      onClose();
    } catch (err) { toast.error((err as Error).message || 'Pengeluaran gagal disimpan.'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto">
        <DialogHeader className="text-left"><DialogTitle>{old ? 'Ubah pengeluaran' : 'Catat pengeluaran'}</DialogTitle><DialogDescription>Uang yang diambil dari laci saat shift dicatat di Shift & Kas.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-4 text-sm font-medium">
          <label className="col-span-2">Untuk apa<Input required maxLength={120} className={FIELD} value={f.title} onChange={e => set({ title: e.target.value })} /></label>
          <label>Jumlah (Rp)<Input required inputMode="numeric" className={FIELD} value={f.amount ? f.amount.toLocaleString('id-ID') : ''} onChange={e => set({ amount: digits(e.target.value) })} /></label>
          <label>Tanggal<Input required type="date" max={jakartaDate()} className={FIELD} value={f.date} onChange={e => set({ date: e.target.value })} /></label>
          <label>Kategori<select className={FIELD} value={f.categoryId} onChange={e => set({ categoryId: e.target.value })}>{categories.map(c => <option key={String(c.id)} value={String(c.id)}>{c.name}</option>)}<option value="">Lainnya</option></select></label>
          <label>Dibayar dengan<select className={FIELD} value={f.paymentMethodId} onChange={e => set({ paymentMethodId: e.target.value })}>{methods.map(m => <option key={String(m.id)} value={String(m.id)}>{m.name}</option>)}</select></label>
          {!scope && <label className="col-span-2">Outlet<select className={FIELD} value={f.outletId} onChange={e => set({ outletId: e.target.value })}><option value="">Umum, bukan outlet tertentu</option>{outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}</select></label>}
          <label className="col-span-2">Catatan<Textarea rows={2} className="mt-1.5 text-base" value={f.notes} onChange={e => set({ notes: e.target.value })} /></label>
          <Button type="submit" className="col-span-2 h-12 text-base" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Simpan</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
