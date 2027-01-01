import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { dbDelete, dbInsert, dbUpdate, type ExpenseCategory } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';

const COLORS = ['#FBBF24', '#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#10B981', '#6B7280'];
const ICONS = ['💡', '🏠', '👤', '🚚', '🧰', '📦', '🍽️', '💊', '📱', '✂️', '🎓', '💼', '🛒', '💸', '🛠️', '🚗'];

export const sortCategories = (rows: ExpenseCategory[]) => rows.filter(c => !c.isDeleted).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
const attempt = (work: Promise<unknown>) => work.catch(e => { toast.error((e as Error).message || 'Kategori gagal disimpan.'); });

export default function ExpenseCategories({ categories, onClose }: { categories: ExpenseCategory[]; onClose: () => void }) {
  const [form, setForm] = useState<Pick<ExpenseCategory, 'id' | 'name' | 'icon' | 'color'> | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const move = (from: number, to: number) => {
    const next = [...categories];
    next.splice(to, 0, ...next.splice(from, 1));
    void attempt(Promise.all(next.map((c, order) => (c.order === order ? null : dbUpdate('expenseCategories', c.id!, { order })))));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { id, icon, color } = form!;
    const data = { name: form!.name.trim(), icon, color };
    try {
      await (id ? dbUpdate('expenseCategories', id, data) : dbInsert('expenseCategories', { ...data, order: categories.length, createdAt: new Date().toISOString() }));
      setForm(null);
    } catch (err) { toast.error((err as Error).message || 'Kategori gagal disimpan.'); }
  };
  return (
    <Dialog open onOpenChange={on => !on && (form ? setForm(null) : onClose())}>
      <DialogContent className="flex max-h-[94dvh] max-w-lg flex-col">
        <DialogHeader className="text-left"><DialogTitle>{form ? (form.id ? 'Ubah kategori' : 'Kategori baru') : 'Kategori pengeluaran'}</DialogTitle><DialogDescription>Dipakai untuk mengelompokkan biaya di laporan.</DialogDescription></DialogHeader>
        {form ? (
          <form onSubmit={save} className="space-y-4 overflow-y-auto p-1 text-sm">
            <label className="block font-medium">Nama<Input autoFocus required maxLength={40} className="mt-1.5 h-12 text-base" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <div role="group" aria-label="Gambar" className="grid grid-cols-8 gap-1.5">{ICONS.map(i => <button key={i} type="button" aria-label={i} aria-pressed={form.icon === i} onClick={() => setForm({ ...form, icon: i })} className={cn('grid aspect-square place-items-center rounded-lg border text-xl', form.icon === i && 'border-primary bg-primary/10 ring-2 ring-primary')}>{i}</button>)}</div>
            <div role="group" aria-label="Warna" className="grid grid-cols-8 gap-1.5">{COLORS.map(c => <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={form.color === c} onClick={() => setForm({ ...form, color: c })} className={cn('aspect-square rounded-lg', form.color === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')} style={{ background: c }} />)}</div>
            <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="h-12" onClick={() => setForm(null)}>Kembali</Button><Button type="submit" className="h-12">Simpan</Button></div>
          </form>
        ) : <>
          {categories.length ? <ul className="min-h-0 divide-y overflow-y-auto rounded-xl border">{categories.map((c, i) => (
            <li key={String(c.id)} className="flex items-center gap-1 p-2"><span aria-hidden="true" className="mr-2 grid size-10 place-items-center rounded-lg text-lg" style={{ background: `${c.color}22` }}>{c.icon}</span><b className="min-w-0 flex-1 truncate font-medium">{c.name}</b>
              {asking === String(c.id) ? <><Button variant="destructive" className="h-11" onClick={() => void attempt(dbDelete('expenseCategories', c.id!))}>Hapus</Button><Button variant="outline" className="h-11" onClick={() => setAsking(null)}>Batal</Button></> : <>
                <Button variant="ghost" className="size-11 p-0" aria-label={`Naikkan ${c.name}`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button variant="ghost" className="size-11 p-0" aria-label={`Turunkan ${c.name}`} disabled={i === categories.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button>
                <Button variant="ghost" className="size-11 p-0" aria-label={`Ubah ${c.name}`} onClick={() => setForm(c)}><Pencil /></Button><Button variant="ghost" className="size-11 p-0 text-destructive" aria-label={`Hapus ${c.name}`} onClick={() => setAsking(String(c.id))}><Trash2 /></Button></>}</li>
          ))}</ul> : <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Belum ada kategori.</p>}
          <Button className="h-12" onClick={() => setForm({ name: '', icon: ICONS[5], color: COLORS[5] })}><Plus />Tambah kategori</Button>
        </>}
      </DialogContent>
    </Dialog>
  );
}
