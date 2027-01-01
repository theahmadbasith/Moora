import { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { CategoryLike } from '@/domain/categories';
import { dbDelete, dbInsert, dbUpdate } from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { cn } from '@/lib/utils';

const COLORS = ['#FBBF24', '#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#10B981', '#6B7280'];
const ICONS = ['☕', '🧋', '🍜', '🍰', '🍟', '🥤', '🍚', '🥗', '💡', '🏠', '🚚', '🧰', '📦', '🍽️', '📱', '🛒', '💸'];

const attempt = (work: Promise<unknown>) => work.catch(e => { toast.error((e as Error).message || 'Kategori gagal disimpan.'); });

interface Props { table: 'categories' | 'expenseCategories'; title: string; note: string; categories: CategoryLike[]; /** Tampilkan pilihan dimasak di dapur. */ kitchen?: boolean; onClose: () => void }

export default function CategoryManager({ table, title, note, categories, kitchen, onClose }: Props) {
  const [form, setForm] = useState<Omit<CategoryLike, 'order'> | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const move = (from: number, to: number) => {
    const next = [...categories];
    next.splice(to, 0, ...next.splice(from, 1));
    void attempt(Promise.all(next.map((c, order) => (c.order === order ? null : dbUpdate(table, c.id!, { order })))));
  };
  const drag = useDragOrder(move);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { id, icon, color, needsKitchen } = form!;
    const data = { name: form!.name.trim(), icon, color, ...(kitchen && { needsKitchen: needsKitchen !== false }) };
    try {
      await (id ? dbUpdate(table, id, data) : dbInsert(table, { ...data, order: categories.length, createdAt: new Date().toISOString() }));
      setForm(null);
    } catch (err) { toast.error((err as Error).message || 'Kategori gagal disimpan.'); }
  };
  return (
    <Dialog open onOpenChange={on => !on && (form ? setForm(null) : onClose())}>
      <DialogContent className="flex max-h-[94dvh] max-w-lg flex-col">
        <DialogHeader className="text-left"><DialogTitle>{form ? (form.id ? 'Ubah kategori' : 'Kategori baru') : title}</DialogTitle><DialogDescription>{note}</DialogDescription></DialogHeader>
        {form ? (
          <form onSubmit={save} className="space-y-4 overflow-y-auto p-1 text-sm">
            <label className="block font-medium">Nama<Input autoFocus required maxLength={40} className="mt-1.5 h-12 text-base" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <div role="group" aria-label="Gambar" className="grid grid-cols-8 gap-1.5">{ICONS.map(i => <button key={i} type="button" aria-label={i} aria-pressed={form.icon === i} onClick={() => setForm({ ...form, icon: i })} className={cn('grid aspect-square place-items-center rounded-lg border text-xl', form.icon === i && 'border-primary bg-primary/10 ring-2 ring-primary')}>{i}</button>)}</div>
            <div role="group" aria-label="Warna" className="grid grid-cols-8 gap-1.5">{COLORS.map(c => <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={form.color === c} onClick={() => setForm({ ...form, color: c })} className={cn('aspect-square rounded-lg', form.color === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')} style={{ background: c }} />)}</div>
            {kitchen && <label className="flex items-center gap-4 rounded-xl border p-3.5"><span className="flex-1"><b className="block font-medium">Disiapkan di dapur</b><span className="text-muted-foreground">Matikan untuk barang yang langsung diserahkan, misalnya air kemasan.</span></span><Switch aria-label="Disiapkan di dapur" checked={form.needsKitchen !== false} onCheckedChange={needsKitchen => setForm({ ...form, needsKitchen })} /></label>}
            <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="h-12" onClick={() => setForm(null)}>Kembali</Button><Button type="submit" className="h-12">Simpan</Button></div>
          </form>
        ) : <>
          {categories.length ? <ul className="min-h-0 divide-y overflow-y-auto rounded-xl border">{categories.map((c, i) => (
            <li key={String(c.id)} {...drag.item(i)} className={cn('flex items-center gap-1 bg-background p-2', TARGET)}><span {...drag.handle(i)} className={HANDLE}><GripVertical className="size-5" /></span><span aria-hidden="true" className="mr-2 grid size-10 place-items-center rounded-lg text-lg" style={{ background: `${c.color}22` }}>{c.icon}</span><b className="min-w-0 flex-1 truncate font-medium">{c.name}</b>
              {asking === String(c.id) ? <><Button variant="destructive" className="h-11" onClick={() => void attempt(dbDelete(table, c.id!))}>Hapus</Button><Button variant="outline" className="h-11" onClick={() => setAsking(null)}>Batal</Button></> : <>
                <Button variant="ghost" className="size-11 p-0" aria-label={`Naikkan ${c.name}`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button variant="ghost" className="size-11 p-0" aria-label={`Turunkan ${c.name}`} disabled={i === categories.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button>
                <Button variant="ghost" className="size-11 p-0" aria-label={`Ubah ${c.name}`} onClick={() => setForm(c)}><Pencil /></Button><Button variant="ghost" className="size-11 p-0 text-destructive" aria-label={`Hapus ${c.name}`} onClick={() => setAsking(String(c.id))}><Trash2 /></Button></>}</li>
          ))}</ul> : <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Belum ada kategori.</p>}
          <Button className="h-12" onClick={() => setForm({ name: '', icon: ICONS[0], color: COLORS[5] })}><Plus />Tambah kategori</Button>
        </>}
      </DialogContent>
    </Dialog>
  );
}
