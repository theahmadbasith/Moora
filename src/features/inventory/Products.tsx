import { useMemo, useState } from 'react';
import { ImageIcon, Pencil, Plus, ScanBarcode, Search, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import CategoryManager from '@/components/CategoryManager';
import CodeScanner from '@/components/CodeScanner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOutletFeatures } from '@/data/features';
import { useStock } from '@/data/stock';
import { sortCategories } from '@/domain/categories';
import { dbDelete, useDbQuery, type Category, type Product } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useScanner } from '@/hooks/use-scanner';
import { cldThumb } from '@/lib/cld';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import ProductForm from './components/ProductForm';

const STEP = 60;
const LOW = 5;

export default function Products() {
  const { canEdit } = usePermissions();
  const edit = canEdit('products');
  const { kitchen } = useOutletFeatures();
  const stock = useStock();
  const { products } = stock;
  const rawCategories = useDbQuery<Category>('categories');
  const categories = useMemo(() => sortCategories(rawCategories), [rawCategories]);
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [shown, setShown] = useState(STEP);
  const [form, setForm] = useState<Product | 'baru' | null>(null);
  const [remove, setRemove] = useState<Product | null>(null);
  const [manage, setManage] = useState(false);
  const [camera, setCamera] = useState(false);

  const scan = (code: string) => {
    const found = products.find(p => p.barcode === code || p.sku?.toLowerCase() === code.toLowerCase());
    setCategory('');
    setText(code);
    if (!found) toast.error(`Barang dengan kode ${code} belum ada.`); else if (edit) setForm(found);
  };
  useScanner(scan, !form && !manage);

  const nameOf = new Map(categories.map(c => [String(c.id), c]));
  const word = text.trim().toLowerCase();
  const list = products.filter(p => (!category || String(p.categoryId) === category) && (!word || [p.name, p.sku, p.barcode].some(v => v?.toLowerCase().includes(word)))).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Cari produk" placeholder="Cari nama, SKU, atau barcode" className="h-12 bg-card pl-10 pr-12 text-base" value={text} onChange={e => { setText(e.target.value); setShown(STEP); }} /><button type="button" aria-label="Pindai barcode" onClick={() => setCamera(true)} className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg hover:bg-accent"><ScanBarcode className="size-5" /></button></div>
        <select aria-label="Kategori" className="h-12 min-w-44 rounded-xl border bg-card px-3 text-sm" value={category} onChange={e => { setCategory(e.target.value); setShown(STEP); }}><option value="">Semua kategori</option>{categories.map(c => <option key={String(c.id)} value={String(c.id)}>{c.name}</option>)}</select>
        {edit && <><Button variant="outline" className="h-12" onClick={() => setManage(true)}><Tags />Kategori</Button><Button className="h-12" onClick={() => (categories.length ? setForm('baru') : setManage(true))}><Plus />Tambah produk</Button></>}
      </div>
      <p className="text-sm text-muted-foreground">{list.length} produk</p>
      {!list.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">{products.length ? 'Produk tidak ditemukan.' : 'Belum ada produk. Buat kategori dulu, lalu tambahkan produknya.'}</p> : (
        <ul className="grid gap-3 lg:grid-cols-2">{list.slice(0, shown).map(p => (
          <li key={String(p.id)} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
            {p.photo ? <img src={cldThumb(p.photo)} alt="" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-xl object-cover" /> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><ImageIcon className="size-6" /></span>}
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-sm text-muted-foreground">{[nameOf.get(String(p.categoryId))?.name, p.sku].filter(Boolean).join(', ')}</p><p className="text-sm"><b className="tabular-nums">{rp(p.price)}</b><span className={cn('ml-2', p.trackStock !== false && p.stock <= LOW ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{p.trackStock === false ? 'Selalu ada' : p.stock <= 0 ? 'Stok habis' : `Stok ${p.stock} ${p.unit ?? ''}`}</span></p></div>
            {edit && <div className="flex gap-1.5"><Button variant="outline" className="size-11 p-0" aria-label={`Ubah ${p.name}`} onClick={() => setForm(p)}><Pencil /></Button><Button variant="outline" className="size-11 p-0 text-destructive" aria-label={`Hapus ${p.name}`} onClick={() => setRemove(p)}><Trash2 /></Button></div>}
          </li>
        ))}</ul>
      )}
      {list.length > shown && <Button variant="outline" className="h-12 w-full" onClick={() => setShown(n => n + STEP)}>Tampilkan lagi ({list.length - shown})</Button>}
      {form && <ProductForm product={form === 'baru' ? null : form} stock={stock} categories={categories} onClose={() => setForm(null)} />}
      {manage && <CategoryManager table="categories" title="Kategori produk" note="Urutan di sini dipakai di kasir dan self order." categories={categories} kitchen={kitchen} onClose={() => setManage(false)} />}
      {remove && <ConfirmDialog title={`Hapus ${remove.name}?`} note="Produk hilang dari kasir dan self order di semua outlet. Transaksi lama tidak berubah." done="Produk dihapus." onConfirm={() => dbDelete('products', remove.id!)} onClose={() => setRemove(null)} />}
      <CodeScanner open={camera} onClose={() => setCamera(false)} onScan={scan} />
    </div>
  );
}
