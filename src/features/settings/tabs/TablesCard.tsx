import { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { outletTables } from '@/domain/tables';
import { dbUpdate, useDbQuery, type Outlet, type StoreSettings } from '@/hooks/db-hooks';

/** Meja tiap outlet untuk pilihan "Makan di Tempat" di kasir. Area dan QR-nya ada di menu Self Order. */
export default function TablesCard({ settings }: { settings?: StoreSettings }) {
  const outlets = useDbQuery<Outlet>('outlets').filter(o => o.isActive !== false);
  const [chosen, setChosen] = useState('');
  const [name, setName] = useState('');
  const outlet = outlets.find(o => String(o.id) === chosen) ?? outlets[0];
  const tables = outletTables(outlet, settings);

  if (!outlet) return <p className="p-4 text-sm text-muted-foreground">Buat outlet dulu, lalu atur mejanya di sini.</p>;

  const save = async (next: string[]): Promise<boolean> => {
    try { await dbUpdate('outlets', outlet.id!, { tables: next }); return true; } catch (e) { toast.error((e as Error).message); return false; }
  };
  const add = async () => {
    const value = name.trim();
    if (!value) return;
    if (tables.some(t => t.toLowerCase() === value.toLowerCase())) { toast.error(`${value} sudah ada.`); return; }
    if (await save([...tables, value])) setName('');
  };
  return (
    <div className="space-y-3 p-4">
      {outlets.length > 1 && (
        <select aria-label="Outlet" value={String(outlet.id)} onChange={e => setChosen(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm font-medium">
          {outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}
        </select>
      )}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void add(); }}>
        <Input aria-label="Nama meja" value={name} onChange={e => setName(e.target.value)} placeholder="Teras - 1" maxLength={60} className="h-11" />
        <Button type="submit" className="h-11" disabled={!name.trim()}>Tambah</Button>
      </form>
      {tables.length === 0 ? <p className="text-xs text-muted-foreground">Belum ada meja. Kasir tetap bisa memakai Bawa Pulang.</p> : (
        <ul className="flex flex-wrap gap-2">{tables.map(t => (
          <li key={t} className="flex items-center gap-1 rounded-lg border bg-background pl-3 text-sm">{t}
            <button type="button" aria-label={`Hapus ${t}`} className="grid size-10 place-items-center text-muted-foreground hover:text-destructive" onClick={() => void save(tables.filter(x => x !== t))}><X className="size-4" /></button></li>))}</ul>
      )}
    </div>
  );
}
