import { useState } from 'react';
import { Camera, ImageIcon, Loader2, ScanBarcode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { sellAtOutlets, type useStock } from '@/data/stock';
import { cleanVariants, nextSku } from '@/domain/product';
import { UNITS } from '@/domain/product-import';
import { dbInsert, dbUpdate, dbUploadFile, useDbQuery, type Brand, type Category, type Product } from '@/hooks/db-hooks';
import { compressImage } from '@/lib/image-utils';
import { digits, rp } from '@/lib/money';
import PhotoCropModal from './PhotoCropModal';
import ProductVariantEditor from './ProductVariantEditor';

const FIELD = 'mt-1.5 h-12 w-full rounded-lg border bg-card px-3 text-base';
interface Props { product: Product | null; stock: ReturnType<typeof useStock>; categories: Category[]; onClose: () => void }

export default function ProductForm({ product: old, stock: { products, outlets, rows }, categories, onClose }: Props) {
  const brands = useDbQuery<Brand>('brands');
  const [f, setF] = useState(() => ({
    name: old?.name ?? '', sku: old?.sku ?? '', barcode: old?.barcode ?? '', categoryId: String(old?.categoryId ?? categories[0]?.id ?? ''), brandId: String((old ? old.brandId : brands.length === 1 && brands[0].id) || ''),
    price: old?.price ?? 0, hpp: old?.hpp ?? 0, stock: old?.stock ?? 0, unit: old?.unit || 'pcs', trackStock: old?.trackStock !== false, photo: old?.photo ?? '', variants: structuredClone(old?.variants ?? []),
  }));
  const set = (part: Partial<typeof f>) => setF(was => ({ ...was, ...part }));
  // Outlet tanpa menu sendiri langsung memakai katalog, jadi tidak perlu dipilih.
  const ownMenu = new Set(rows.map(r => String(r.outletId)));
  const places = outlets.filter(o => ownMenu.has(String(o.id)) && (!f.brandId || String(o.brandId) === f.brandId));
  const [skipped, setSkipped] = useState<string[]>([]);
  const stocked = rows.filter(r => String(r.productId) === String(old?.id)).length;
  const [crop, setCrop] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const others = products.filter(p => String(p.id) !== String(old?.id));
    const sku = f.sku.trim() || nextSku(f.name, products.map(p => p.sku));
    const barcode = f.barcode.trim();
    const { groups, problem } = cleanVariants(f.variants);
    const clash = others.find(p => p.sku?.toLowerCase() === sku.toLowerCase() || (barcode && p.barcode === barcode));
    if (problem) return void toast.error(problem);
    if (clash) return void toast.error(`SKU atau barcode ini sudah dipakai ${clash.name}.`);
    setBusy(true);
    try {
      let photo = f.photo;
      if (photo.startsWith('data:')) photo = await dbUploadFile('products', await compressImage(await (await fetch(photo)).blob(), 0.3));
      const now = new Date().toISOString();
      const category = categories.find(c => String(c.id) === f.categoryId);
      const data = {
        name: f.name.trim(), sku, barcode: barcode || null, categoryId: category?.id ?? f.categoryId, brandId: f.brandId || null, price: f.price, hpp: f.hpp, unit: f.unit, trackStock: f.trackStock, variants: groups, photo: photo || null, updatedAt: now,
        // Stok hanya ditulis bila diubah di sini, supaya penjualan yang sedang berjalan tidak tertimpa.
        ...(!old || (!stocked && f.stock !== old.stock) ? { stock: f.trackStock ? f.stock : 0 } : {}),
      };
      if (old) await dbUpdate('products', old.id!, data);
      else await sellAtOutlets(await dbInsert('products', { ...data, createdAt: now }), places.map(o => String(o.id)).filter(id => !skipped.includes(id)), f.trackStock ? f.stock : 0);
      toast.success('Produk disimpan.');
      onClose();
    } catch (err) { toast.error((err as Error).message || 'Produk gagal disimpan.', f.photo.startsWith('data:') ? { description: 'Mengunggah foto memerlukan internet. Simpan tanpa foto bila sedang offline.' } : undefined); } finally { setBusy(false); }
  };
  const pickPhoto = (label: string, Icon: typeof Camera, capture?: 'environment') => (
    <Button type="button" variant="outline" className="h-11" asChild><label className="cursor-pointer"><Icon />{label}<input type="file" accept="image/*" capture={capture} className="sr-only" onChange={e => { setCrop(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label></Button>
  );
  const money = (label: string, key: 'price' | 'hpp') => <label>{label}<Input inputMode="numeric" placeholder="0" className={FIELD} value={f[key] ? f[key].toLocaleString('id-ID') : ''} onChange={e => set({ [key]: digits(e.target.value) })} /></label>;
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="flex max-h-[94dvh] max-w-2xl flex-col">
        <DialogHeader className="text-left"><DialogTitle>{old ? `Ubah ${old.name}` : 'Tambah produk'}</DialogTitle><DialogDescription>Harga khusus per outlet diatur di Merek & Outlet.</DialogDescription></DialogHeader>
        <form id="produk" onSubmit={save} className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto p-1 text-sm font-medium">
          <div className="flex items-center gap-3">{f.photo ? <img src={f.photo} alt="Foto produk" className="size-24 rounded-xl object-cover" /> : <span className="grid size-24 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><ImageIcon className="size-8" /></span>}
            <div className="flex flex-wrap gap-2">{pickPhoto('Kamera', Camera, 'environment')}{pickPhoto('Galeri', ImageIcon)}{f.photo && <Button type="button" variant="outline" className="h-11 text-destructive" onClick={() => set({ photo: '' })}><Trash2 />Hapus foto</Button>}</div></div>
          <label className="block">Nama<Input required maxLength={80} className={FIELD} value={f.name} onChange={e => set({ name: e.target.value })} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Kategori<select required className={FIELD} value={f.categoryId} onChange={e => set({ categoryId: e.target.value })}>{categories.map(c => <option key={String(c.id)} value={String(c.id)}>{c.name}</option>)}</select></label>
            {brands.length > 1 && <label>Merek<select className={FIELD} value={f.brandId} onChange={e => set({ brandId: e.target.value })}><option value="">Semua merek</option>{brands.map(b => <option key={String(b.id)} value={String(b.id)}>{b.name}</option>)}</select></label>}
            {money('Harga jual (Rp)', 'price')}{money('Harga modal atau HPP (Rp)', 'hpp')}
            <label>Barcode<span className="relative block"><Input className={`${FIELD} pr-12`} value={f.barcode} onChange={e => set({ barcode: e.target.value })} /><button type="button" aria-label="Pindai barcode produk" onClick={() => setCamera(true)} className="absolute bottom-1 right-1 grid size-10 place-items-center rounded-lg hover:bg-accent"><ScanBarcode className="size-5" /></button></span></label>
            <label>SKU<Input placeholder="Dibuat otomatis" className={FIELD} value={f.sku} onChange={e => set({ sku: e.target.value })} /></label>
          </div>
          {f.price > 0 && f.hpp > 0 && <p className={f.price < f.hpp ? 'text-destructive' : 'font-normal text-muted-foreground'}>{f.price < f.hpp ? `Harga jual lebih rendah ${rp(f.hpp - f.price)} dari modal.` : `Untung ${rp(f.price - f.hpp)} per ${f.unit}.`}</p>}
          <div className="space-y-3 rounded-xl border p-3.5">
            <label className="flex items-center gap-4"><span className="flex-1">Hitung stok<span className="block font-normal text-muted-foreground">Matikan untuk menu yang dibuat saat dipesan.</span></span><Switch aria-label="Hitung stok" checked={f.trackStock} onCheckedChange={trackStock => set({ trackStock })} /></label>
            <div className="grid grid-cols-2 gap-4">{f.trackStock && <label>Stok{!old && ' awal'}<Input inputMode="numeric" className={FIELD} disabled={stocked > 0} value={f.stock} onChange={e => set({ stock: digits(e.target.value) })} /></label>}<label>Satuan<select className={FIELD} value={f.unit} onChange={e => set({ unit: e.target.value })}>{[...new Set([f.unit, ...UNITS])].map(u => <option key={u}>{u}</option>)}</select></label></div>
            {f.trackStock && stocked > 0 && <p className="font-normal text-muted-foreground">Jumlah dari {stocked} outlet. Ubah lewat Manajemen Stok.</p>}
          </div>
          {!old && places.length > 0 && <fieldset className="rounded-xl border p-3.5"><legend className="px-1">Dijual di</legend>{places.map(o => { const id = String(o.id); return <label key={id} className="flex min-h-11 items-center gap-3 font-normal"><input type="checkbox" className="size-5 accent-primary" checked={!skipped.includes(id)} onChange={e => setSkipped(e.target.checked ? skipped.filter(x => x !== id) : [...skipped, id])} />{o.name}</label>; })}</fieldset>}
          <ProductVariantEditor variants={f.variants} onChange={variants => set({ variants })} />
        </form>
        <Button type="submit" form="produk" className="h-12 text-base" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Simpan</Button>
        <PhotoCropModal open={!!crop} file={crop} onOpenChange={on => !on && setCrop(null)} onCropped={photo => { set({ photo }); setCrop(null); }} />
        <CodeScanner open={camera} onClose={() => setCamera(false)} onScan={barcode => set({ barcode })} />
      </DialogContent>
    </Dialog>
  );
}
