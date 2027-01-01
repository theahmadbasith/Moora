import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { MenuRow } from '@/data/accounts';
import type { Outlet, Product } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';

interface Props {
  products: Product[];
  rows: Map<string, MenuRow>;
  onChange: (rows: Map<string, MenuRow>) => void;
  /** Stok awal hanya bisa diisi untuk produk yang belum pernah diatur di outlet ini. */
  existing: Set<string>;
  copySources: Outlet[];
  onCopy: (outletId: string) => Promise<void>;
}

const digits = (v: string) => v.replace(/\D/g, '');

export default function MenuEditor({ products, rows, onChange, existing, copySources, onCopy }: Props) {
  const [search, setSearch] = useState('');
  const [copying, setCopying] = useState(false);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter(p => p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)) : products;
  }, [products, search]);
  const activeCount = products.filter(p => rows.get(String(p.id))?.isActive).length;

  const patch = (id: string, change: Partial<MenuRow>) => {
    const next = new Map(rows);
    next.set(id, { ...(rows.get(id) ?? { productId: id, isActive: false, price: null, stock: 0, minStock: 0 }), ...change });
    onChange(next);
  };
  const setAll = (isActive: boolean) => {
    const next = new Map(rows);
    for (const p of shown) {
      const id = String(p.id);
      next.set(id, { ...(rows.get(id) ?? { productId: id, price: null, stock: 0, minStock: 0 }), isActive });
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari produk" className="pl-9 h-11" aria-label="Cari produk" />
        </div>
        {copySources.length > 0 && (
          <Select value="" disabled={copying} onValueChange={async id => { setCopying(true); try { await onCopy(id); } finally { setCopying(false); } }}>
            <SelectTrigger className="h-11 sm:w-56"><SelectValue placeholder={copying ? 'Menyalin...' : 'Salin menu dari outlet'} /></SelectTrigger>
            <SelectContent>{copySources.map(o => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{activeCount} dari {products.length} produk dijual di outlet ini</span>
        <span className="flex gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => setAll(true)}>Aktifkan semua</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setAll(false)}>Matikan semua</Button>
        </span>
      </div>

      {shown.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {products.length ? 'Produk tidak ditemukan.' : 'Belum ada produk untuk merek ini. Tambahkan dulu di Daftar Produk.'}
        </p>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {shown.map(p => {
          const id = String(p.id);
          const row = rows.get(id);
          const on = !!row?.isActive;
          return (
            <li key={id} className="p-3 sm:flex sm:items-center sm:gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Switch checked={on} onCheckedChange={v => patch(id, { isActive: v })} aria-label={`Jual ${p.name}`} />
                <div className={cn('min-w-0', !on && 'opacity-60')}>
                  <p className="text-sm font-semibold truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground">Harga katalog Rp {Number(p.price).toLocaleString('id-ID')}</p>
                </div>
              </div>
              {on && (
                <div className="mt-3 sm:mt-0 grid grid-cols-3 gap-2 sm:w-80">
                  <label className="text-[11px] text-muted-foreground">Harga outlet
                    <Input inputMode="numeric" className="h-10" placeholder={String(p.price)} value={row?.price ?? ''}
                      onChange={e => patch(id, { price: digits(e.target.value) === '' ? null : Number(digits(e.target.value)) })} />
                  </label>
                  <label className="text-[11px] text-muted-foreground">{existing.has(id) ? 'Stok saat ini' : 'Stok awal'}
                    <Input inputMode="numeric" className="h-10" disabled={p.trackStock === false || existing.has(id)} value={p.trackStock === false ? '' : row?.stock ?? 0}
                      placeholder="Tanpa stok" onChange={e => patch(id, { stock: Number(digits(e.target.value)) })} />
                  </label>
                  <label className="text-[11px] text-muted-foreground">Batas menipis
                    <Input inputMode="numeric" className="h-10" disabled={p.trackStock === false} value={row?.minStock ?? 0}
                      onChange={e => patch(id, { minStock: Number(digits(e.target.value)) })} />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
