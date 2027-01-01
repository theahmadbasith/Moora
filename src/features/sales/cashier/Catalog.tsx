import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScanBarcode, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { markedUp } from '@/domain/channels';
import type { Product } from '@/hooks/db-hooks';
import { useScanner } from '@/hooks/use-scanner';
import { cldThumb } from '@/lib/cld';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import BarcodeScanner from '@/features/inventory/components/BarcodeScanner';
import { useCashier } from './use-cashier';

/** Bunyi pendek agar kasir tidak perlu melihat layar saat memindai. */
const beep = typeof Audio === 'undefined' ? null : new Audio('/beep.mp3');
const play = () => { if (beep) { beep.currentTime = 0; beep.play().catch(() => {}); } };

const Tile = memo(function Tile({ product, price, color, left, qty, onPick }: { product: Product; price: number; color?: string; left: number; qty: number; onPick: (p: Product) => void }) {
  const out = left <= 0 && qty === 0;
  return (
    <button type="button" disabled={out} onClick={() => onPick(product)} data-product={product.id}
      className={cn('relative flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-transform active:scale-[0.97]', qty > 0 && 'border-primary ring-1 ring-primary', out && 'opacity-55')}>
      {product.photo
        ? <img src={cldThumb(product.photo)} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-muted object-cover" />
        : <span aria-hidden="true" className="grid aspect-[4/3] w-full place-items-center text-2xl font-bold" style={{ background: `color-mix(in srgb, ${color || '#64748b'} 14%, transparent)`, color: color || '#64748b' }}>{product.name.slice(0, 2).toUpperCase()}</span>}
      <span className="flex flex-1 flex-col gap-1 p-2.5">
        <span className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</span>
        <span className="mt-auto flex items-baseline justify-between gap-2">
          <span className="text-sm font-bold text-primary">{rp(price)}</span>
          {left !== Infinity && <span className={cn('text-xs tabular-nums', left <= 5 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-muted-foreground')}>{out ? 'Habis' : `Sisa ${Math.max(0, left)}`}</span>}
        </span>
      </span>
      {qty > 0 && <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-primary px-2 text-sm font-bold text-primary-foreground shadow">{qty}</span>}
    </button>
  );
});

export default function Catalog({ onPick, scanning }: { onPick: (product: Product) => void; scanning: boolean }) {
  const { menu, menuLoading, categories, markup, leftOf, draft, outlet } = useCashier();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [camera, setCamera] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const text = useDeferredValue(search.trim().toLowerCase());

  const order = useMemo(() => new Map(categories.map((c, i) => [String(c.id), i])), [categories]);
  const colors = useMemo(() => new Map(categories.map(c => [String(c.id), c.color])), [categories]);
  const used = useMemo(() => categories.filter(c => menu.some(p => String(p.categoryId) === String(c.id))), [categories, menu]);
  const shown = useMemo(() => menu
    .filter(p => (text ? `${p.name} ${p.sku ?? ''} ${p.barcode ?? ''}`.toLowerCase().includes(text) : !category || String(p.categoryId) === category))
    .sort((a, b) => (order.get(String(a.categoryId)) ?? 999) - (order.get(String(b.categoryId)) ?? 999) || a.name.localeCompare(b.name)), [menu, text, category, order]);

  const findCode = (code: string) => {
    const wanted = code.trim().toLowerCase();
    return menu.find(p => String(p.barcode ?? '').toLowerCase() === wanted || String(p.sku ?? '').toLowerCase() === wanted);
  };
  const scan = (code: string) => {
    const product = findCode(code);
    if (product) { play(); onPick(product); } else toast.error(`Kode ${code} tidak ada di menu outlet ini.`);
  };
  useScanner(scan, scanning && !camera);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); box.current?.focus(); box.current?.select(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const product = findCode(search) ?? (shown.length === 1 ? shown[0] : undefined);
    if (product) { onPick(product); setSearch(''); } else if (search.trim() && !shown.length) toast.error('Menu tidak ditemukan.');
  };

  return (
    <section aria-label="Daftar menu" className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 sm:gap-3">
      <form onSubmit={submit} className="flex shrink-0 gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
          <Input ref={box} id="cari-menu" aria-label="Cari menu" placeholder="Cari nama, SKU, atau barcode" enterKeyHint="search" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} className="h-12 bg-card pl-11 pr-11 text-base" />
          {search && <button type="button" aria-label="Hapus pencarian" onClick={() => { setSearch(''); box.current?.focus(); }} className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center text-muted-foreground"><X className="size-4" /></button>}
        </div>
        <Button type="button" variant="outline" className="h-12 w-12 shrink-0 p-0" aria-label="Pindai dengan kamera" onClick={() => setCamera(true)}><ScanBarcode className="!size-5" /></Button>
      </form>
      <div role="tablist" aria-label="Kategori" className="scrollbar-hide flex shrink-0 gap-2 overflow-x-auto">
        {[{ id: '', name: 'Semua', icon: '' }, ...used].map(c => {
          const active = !text && category === String(c.id);
          return (
            <button key={String(c.id)} type="button" role="tab" aria-selected={active} onClick={() => { setCategory(String(c.id)); setSearch(''); }}
              className={cn('h-11 shrink-0 rounded-full border px-4 text-sm font-medium', active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}>
              {c.icon && <span aria-hidden="true" className="mr-1.5">{c.icon}</span>}{c.name}
            </button>
          );
        })}
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-24 pt-0.5 md:pb-2">
        {menuLoading ? (
          <div aria-label="Memuat menu" className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 sm:gap-3">{Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-muted" />)}</div>
        ) : shown.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 sm:gap-3">
            {shown.map(p => <Tile key={p.id} product={p} price={markedUp(p.price, markup)} color={colors.get(String(p.categoryId))} left={leftOf(p.id!)} qty={draft.lines.filter(l => String(l.product.id) === String(p.id)).reduce((n, l) => n + l.qty, 0)} onPick={onPick} />)}
          </div>
        ) : (
          <p className="px-4 py-16 text-center text-sm leading-relaxed text-muted-foreground">
            {!outlet ? 'Pilih outlet di atas untuk menampilkan menunya.' : text ? `Tidak ada menu yang cocok dengan "${search.trim()}".` : 'Outlet ini belum punya menu. Admin menambahkannya di Outlet & Akun, lalu Atur outlet.'}
          </p>
        )}
      </div>
      <BarcodeScanner open={camera} onClose={() => setCamera(false)} onScan={code => { setCamera(false); scan(code); }} />
    </section>
  );
}
