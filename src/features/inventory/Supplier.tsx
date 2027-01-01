import { useState } from 'react';
import { MessageCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { phoneKey } from '@/domain/customers';
import { dbDelete, dbInsert, dbUpdate, useDbQuery, type Supplier } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { openExternal } from '@/lib/native';

export default function Suppliers() {
  const edit = usePermissions().canEdit('suppliers');
  const all = useDbQuery<Supplier>('suppliers');
  const [text, setText] = useState('');
  const [form, setForm] = useState<Supplier | null>(null);
  const [remove, setRemove] = useState<Supplier | null>(null);
  const word = text.trim().toLowerCase();
  const list = all.filter(s => !word || [s.name, s.phone, s.address].some(v => v?.toLowerCase().includes(word))).sort((a, b) => a.name.localeCompare(b.name));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { id, ...rest } = form!;
    const data = { name: rest.name.trim(), phone: rest.phone.trim(), address: rest.address.trim(), notes: rest.notes.trim() };
    try {
      await (id ? dbUpdate('suppliers', id, data) : dbInsert('suppliers', { ...data, createdAt: new Date().toISOString() }));
      toast.success('Supplier disimpan.');
      setForm(null);
    } catch (err) { toast.error((err as Error).message || 'Supplier gagal disimpan.'); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Cari supplier" placeholder="Cari nama, nomor, atau alamat" className="h-12 bg-card pl-10 text-base" value={text} onChange={e => setText(e.target.value)} /></div>{edit && <Button className="h-12" onClick={() => setForm({ name: '', phone: '', address: '', notes: '' })}><Plus />Tambah supplier</Button>}</div>
      {!list.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">{all.length ? 'Supplier tidak ditemukan.' : 'Belum ada supplier.'}</p> : <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.map(s => (
        <li key={String(s.id)} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-48 flex-1"><p className="font-semibold">{s.name}</p><p className="text-sm text-muted-foreground">{[s.phone, s.address].filter(Boolean).join(', ')}</p>{s.notes && <p className="text-sm">{s.notes}</p>}</div>
          <div className="flex gap-2">{s.phone && <Button variant="outline" className="size-11 p-0" aria-label={`WhatsApp ${s.name}`} onClick={() => void openExternal(`https://wa.me/${phoneKey(s.phone)}`)}><MessageCircle /></Button>}{edit && <><Button variant="outline" className="size-11 p-0" aria-label={`Ubah ${s.name}`} onClick={() => setForm({ ...s, phone: s.phone ?? '', address: s.address ?? '', notes: s.notes ?? '' })}><Pencil /></Button><Button variant="outline" className="size-11 p-0 text-destructive" aria-label={`Hapus ${s.name}`} onClick={() => setRemove(s)}><Trash2 /></Button></>}</div></li>
      ))}</ul>}
      <Dialog open={!!form} onOpenChange={on => !on && setForm(null)}>
        {form && <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto"><DialogHeader className="text-left"><DialogTitle>{form.id ? 'Ubah supplier' : 'Tambah supplier'}</DialogTitle><DialogDescription>Dipilih saat mencatat stok masuk.</DialogDescription></DialogHeader>
          <form onSubmit={save} className="space-y-4 text-sm font-medium">
            <label className="block">Nama<Input required maxLength={80} className="mt-1.5 h-12 text-base" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block">Nomor WhatsApp<Input type="tel" className="mt-1.5 h-12 text-base" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
            <label className="block">Alamat<Textarea rows={2} className="mt-1.5 text-base" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label>
            <label className="block">Catatan<Textarea rows={2} className="mt-1.5 text-base" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
            <Button type="submit" className="h-12 w-full text-base">Simpan</Button>
          </form></DialogContent>}
      </Dialog>
      {remove && <ConfirmDialog title={`Hapus ${remove.name}?`} note="Catatan stok masuk yang lama tidak berubah." done="Supplier dihapus." onConfirm={() => dbDelete('suppliers', remove.id!)} onClose={() => setRemove(null)} />}
    </div>
  );
}
