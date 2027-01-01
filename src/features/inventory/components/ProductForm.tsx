import { useState } from 'react';
import { Loader2, ScanBarcode } from 'lucide-react';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import PhotoField from '@/components/photo/PhotoField';
import { Field, SwitchRow } from '@/components/ui/field';
import { CheckRow } from '@/components/ui/check-row';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Textarea } from '@/components/ui/textarea';
import { sellAtOutlets, type useStock } from '@/data/stock';
import { cleanVariants, nextSku } from '@/domain/product';
import { UNITS } from '@/domain/product-import';
import {
  dbInsert,
  dbUpdate,
  dbUploadFile,
  useDbQuery,
  type Brand,
  type Category,
  type Product,
} from '@/hooks/db-hooks';
import { compressImage } from '@/lib/image-utils';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import ProductVariantEditor from './ProductVariantEditor';

const FIELD = 'h-12 rounded-xl bg-card text-base';
interface Props {
  product: Product | null;
  stock: ReturnType<typeof useStock>;
  categories: Category[];
  onClose: () => void;
}

export default function ProductForm({
  product: old,
  stock: { products, outlets, rows },
  categories,
  onClose,
}: Props) {
  const brands = useDbQuery<Brand>('brands');
  const [f, setF] = useState(() => ({
    name: old?.name ?? '',
    description: old?.description ?? '',
    sku: old?.sku ?? '',
    barcode: old?.barcode ?? '',
    categoryId: String(old?.categoryId ?? categories[0]?.id ?? ''),
    brandId: String(
      (old ? old.brandId : brands.length === 1 && brands[0].id) || '',
    ),
    price: old?.price ?? 0,
    hpp: old?.hpp ?? 0,
    stock: old?.stock ?? 0,
    unit: old?.unit || 'pcs',
    trackStock: old?.trackStock !== false,
    photo: old?.photo ?? '',
    variants: structuredClone(old?.variants ?? []),
  }));
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  // Outlet tanpa menu sendiri langsung memakai katalog, jadi tidak perlu dipilih.
  const ownMenu = new Set(rows.map((r) => String(r.outletId)));
  const places = outlets.filter(
    (o) =>
      ownMenu.has(String(o.id)) &&
      (!f.brandId || String(o.brandId) === f.brandId),
  );
  const [skipped, setSkipped] = useState<string[]>([]);
  const stocked = rows.filter(
    (r) => String(r.productId) === String(old?.id),
  ).length;
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const others = products.filter((p) => String(p.id) !== String(old?.id));
    const sku =
      f.sku.trim() ||
      nextSku(
        f.name,
        products.map((p) => p.sku),
      );
    const barcode = f.barcode.trim();
    const { groups, problem } = cleanVariants(f.variants);
    const clash = others.find(
      (p) =>
        p.sku?.toLowerCase() === sku.toLowerCase() ||
        (barcode && p.barcode === barcode),
    );
    if (problem) return void toast.error(problem);
    if (clash)
      return void toast.error(
        `SKU atau barcode ini sudah dipakai ${clash.name}.`,
      );
    setBusy(true);
    try {
      let photo = f.photo;
      if (photo.startsWith('data:'))
        photo = await dbUploadFile(
          'products',
          await compressImage(await (await fetch(photo)).blob(), 0.3),
        );
      const now = new Date().toISOString();
      const category = categories.find((c) => String(c.id) === f.categoryId);
      const data = {
        name: f.name.trim(),
        description: f.description.trim() || null,
        sku,
        barcode: barcode || null,
        categoryId: category?.id ?? f.categoryId,
        brandId: f.brandId || null,
        price: f.price,
        hpp: f.hpp,
        unit: f.unit,
        trackStock: f.trackStock,
        variants: groups,
        photo: photo || null,
        updatedAt: now,
        // Stok hanya ditulis bila diubah di sini, supaya penjualan yang sedang berjalan tidak tertimpa.
        ...(!old || (!stocked && f.stock !== old.stock)
          ? { stock: f.trackStock ? f.stock : 0 }
          : {}),
      };
      if (old) await dbUpdate('products', old.id!, data);
      else
        await sellAtOutlets(
          await dbInsert('products', { ...data, createdAt: now }),
          places.map((o) => String(o.id)).filter((id) => !skipped.includes(id)),
          f.trackStock ? f.stock : 0,
        );
      toast.success('Produk disimpan.');
      onClose();
    } catch (err) {
      toast.error(
        (err as Error).message || 'Produk gagal disimpan.',
        f.photo.startsWith('data:')
          ? {
              description:
                'Mengunggah foto memerlukan internet. Simpan tanpa foto bila sedang offline.',
            }
          : undefined,
      );
    } finally {
      setBusy(false);
    }
  };
  const money = (label: string, key: 'price' | 'hpp') => (
    <Field label={label} htmlFor={`produk-${key}`}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
        >
          Rp
        </span>
        <Input
          id={`produk-${key}`}
          inputMode="numeric"
          placeholder="0"
          className={cn(FIELD, 'pl-11 tabular-nums')}
          value={f[key] ? f[key].toLocaleString('id-ID') : ''}
          onChange={(event) => set({ [key]: digits(event.target.value) })}
        />
      </div>
    </Field>
  );
  const margin = f.price - f.hpp;

  return (
    <Dialog open onOpenChange={(on) => !on && !busy && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {old ? `Ubah ${old.name}` : 'Tambah produk'}
          </DialogTitle>
          <DialogDescription>
            Harga khusus per outlet diatur di Merek & Outlet.
          </DialogDescription>
        </DialogHeader>
        <form id="produk" onSubmit={save} className="space-y-5">
          <PhotoField
            label="Foto produk"
            value={f.photo}
            onChange={(photo) => set({ photo })}
            note="Foto persegi yang terang paling enak dilihat."
          />
          <Field label="Nama" htmlFor="produk-nama">
            <Input
              id="produk-nama"
              required
              maxLength={80}
              className={FIELD}
              value={f.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
          <Field label="Keterangan" htmlFor="produk-keterangan">
            <Textarea
              id="produk-keterangan"
              rows={2}
              maxLength={200}
              placeholder="Boleh kosong. Misalnya bahan atau rasa."
              className="rounded-xl bg-card text-base"
              value={f.description}
              onChange={(event) => set({ description: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Kategori"
              className={brands.length > 1 ? undefined : 'col-span-2'}
            >
              <SelectBox
                label="Kategori"
                value={f.categoryId}
                onChange={(categoryId) => set({ categoryId })}
                options={optionsOf(categories)}
              />
            </Field>
            {brands.length > 1 && (
              <Field label="Merek">
                <SelectBox
                  label="Merek"
                  value={f.brandId}
                  onChange={(brandId) => set({ brandId })}
                  options={optionsOf(brands, 'Semua merek')}
                />
              </Field>
            )}
            {money('Harga jual', 'price')}
            {money('Harga modal', 'hpp')}
            {f.price > 0 && f.hpp > 0 && (
              <p
                className={cn(
                  'col-span-2 -mt-1 rounded-xl px-3.5 py-2.5 text-sm',
                  margin < 0
                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
                )}
              >
                {margin < 0
                  ? `Harga jual lebih rendah ${rp(-margin)} dari modal.`
                  : `Untung ${rp(margin)} per ${f.unit}, ${Math.round((margin / f.price) * 100)}% dari harga jual.`}
              </p>
            )}
            <Field
              label="Barcode"
              htmlFor="produk-barcode"
              className="max-sm:col-span-2"
            >
              <div className="relative">
                <Input
                  id="produk-barcode"
                  className={cn(FIELD, 'pr-12')}
                  value={f.barcode}
                  onChange={(event) => set({ barcode: event.target.value })}
                />
                <button
                  type="button"
                  aria-label="Pindai barcode produk"
                  onClick={() => setCamera(true)}
                  className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10"
                >
                  <ScanBarcode className="size-5" />
                </button>
              </div>
            </Field>
            <Field
              label="SKU"
              htmlFor="produk-sku"
              className="max-sm:col-span-2"
            >
              <Input
                id="produk-sku"
                placeholder="Dibuat otomatis"
                className={FIELD}
                value={f.sku}
                onChange={(event) => set({ sku: event.target.value })}
              />
            </Field>
          </div>

          <div className="space-y-3">
            <SwitchRow
              label="Hitung stok"
              note="Matikan untuk menu yang dibuat saat dipesan."
              checked={f.trackStock}
              onChange={(trackStock) => set({ trackStock })}
            />
            <div className="grid grid-cols-2 gap-4">
              {f.trackStock && (
                <Field label={old ? 'Stok' : 'Stok awal'} htmlFor="produk-stok">
                  <Input
                    id="produk-stok"
                    inputMode="numeric"
                    className={cn(FIELD, 'tabular-nums')}
                    disabled={stocked > 0}
                    value={f.stock}
                    onChange={(event) =>
                      set({ stock: digits(event.target.value) })
                    }
                  />
                </Field>
              )}
              <Field
                label="Satuan"
                className={f.trackStock ? undefined : 'col-span-2'}
              >
                <SelectBox
                  label="Satuan"
                  value={f.unit}
                  onChange={(unit) => set({ unit })}
                  options={[...new Set([f.unit, ...UNITS])].map((unit) => ({
                    value: unit,
                    label: unit,
                  }))}
                />
              </Field>
            </div>
            {f.trackStock && stocked > 0 && (
              <p className="text-sm text-muted-foreground">
                Jumlah dari {stocked} outlet. Ubah lewat Manajemen Stok.
              </p>
            )}
          </div>

          {!old && places.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-1.5 text-sm font-medium">Dijual di</legend>
              <div className="divide-y rounded-xl border">
                {places.map((outlet) => {
                  const id = String(outlet.id);
                  return (
                    <CheckRow
                      key={id}
                      checked={!skipped.includes(id)}
                      onChange={(on) =>
                        setSkipped(
                          on
                            ? skipped.filter((other) => other !== id)
                            : [...skipped, id],
                        )
                      }
                    >
                      {outlet.name}
                    </CheckRow>
                  );
                })}
              </div>
            </fieldset>
          )}
          <ProductVariantEditor
            variants={f.variants}
            onChange={(variants) => set({ variants })}
          />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-12 sm:px-6"
              disabled={busy}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" className="h-12 sm:px-8" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}Simpan
            </Button>
          </div>
        </form>
        <CodeScanner
          open={camera}
          onClose={() => setCamera(false)}
          onScan={(barcode) => set({ barcode })}
        />
      </DialogContent>
    </Dialog>
  );
}
