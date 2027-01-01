import { useMemo, useState } from 'react';
import { Package, Pencil, Plus, ScanBarcode, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import CategoryManager from '@/components/CategoryManager';
import CodeScanner from '@/components/CodeScanner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { useOutletFeatures } from '@/data/features';
import { useStock } from '@/data/stock';
import { sortCategories } from '@/domain/categories';
import {
  dbDelete,
  useDbQuery,
  type Category,
  type Product,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useScanner } from '@/hooks/use-scanner';
import ProductPhoto from '@/components/ProductPhoto';
import { rp } from '@/lib/money';
import ProductForm from './components/ProductForm';

const STEP = 60;
const LOW = 5;

export default function Products() {
  const { canEdit } = usePermissions();
  const edit = canEdit('products');
  const { kitchen, selfOrder } = useOutletFeatures();
  const stock = useStock();
  const { products } = stock;
  const rawCategories = useDbQuery<Category>('categories');
  const categories = useMemo(
    () => sortCategories(rawCategories),
    [rawCategories],
  );
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [shown, setShown] = useState(STEP);
  const [form, setForm] = useState<Product | 'baru' | null>(null);
  const [remove, setRemove] = useState<Product | null>(null);
  const [manage, setManage] = useState(false);
  const [camera, setCamera] = useState(false);

  const scan = (code: string) => {
    const found = products.find(
      (p) => p.barcode === code || p.sku?.toLowerCase() === code.toLowerCase(),
    );
    setCategory('');
    setText(code);
    if (!found) toast.error(`Barang dengan kode ${code} belum ada.`);
    else if (edit) setForm(found);
  };
  useScanner(scan, !form && !manage);

  const nameOf = new Map(categories.map((c) => [String(c.id), c]));
  const word = text.trim().toLowerCase();
  const list = products
    .filter(
      (p) =>
        (!category || String(p.categoryId) === category) &&
        (!word ||
          [p.name, p.sku, p.barcode].some((v) =>
            v?.toLowerCase().includes(word),
          )),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const empty = products.filter(
    (product) => product.trackStock !== false && product.stock <= 0,
  ).length;
  const few = products.filter(
    (product) =>
      product.trackStock !== false && product.stock > 0 && product.stock <= LOW,
  ).length;
  const choose = (value: string) => {
    setCategory(value);
    setShown(STEP);
  };
  const create = edit && (
    <Button
      className="h-12"
      onClick={() => (categories.length ? setForm('baru') : setManage(true))}
    >
      <Plus />
      Tambah produk
    </Button>
  );
  const where = selfOrder ? 'kasir dan self order' : 'kasir';

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-col gap-2 md:flex-row">
        <SearchField
          label="Cari produk"
          placeholder="Cari nama, SKU, atau barcode"
          className="md:flex-1"
          value={text}
          onChange={(value) => {
            setText(value);
            setShown(STEP);
          }}
          end={
            <button
              type="button"
              aria-label="Pindai barcode"
              onClick={() => setCamera(true)}
              className="grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10"
            >
              <ScanBarcode className="size-5" />
            </button>
          }
        />
        {edit && (
          <div className="grid grid-cols-2 gap-2 md:flex">
            <Button
              variant="outline"
              className="h-12"
              onClick={() => setManage(true)}
            >
              <Tags />
              Kategori
            </Button>
            {create}
          </div>
        )}
      </div>
      {categories.length > 0 && (
        <Segmented
          label="Saring kategori"
          value={category}
          options={[
            { value: '', label: 'Semua', count: products.length },
            ...categories.map((item) => ({
              value: String(item.id),
              label: [item.icon, item.name].filter(Boolean).join(' '),
              count: products.filter(
                (product) => String(product.categoryId) === String(item.id),
              ).length,
            })),
          ]}
          onChange={choose}
        />
      )}
      {(empty > 0 || few > 0) && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {empty > 0 && (
            <StatusPill tone="merah">{empty} stok habis</StatusPill>
          )}
          {few > 0 && <StatusPill tone="kuning">{few} stok menipis</StatusPill>}
        </p>
      )}
      {!list.length ? (
        <EmptyState
          icon={Package}
          title={
            products.length ? 'Produk tidak ditemukan' : 'Belum ada produk'
          }
          note={
            products.length
              ? 'Ubah kata pencarian atau kategori.'
              : 'Buat kategori dulu, lalu tambahkan produknya.'
          }
          action={!products.length && create}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {list.slice(0, shown).map((product) => {
            const counted = product.trackStock !== false;
            const tone: Tone = !counted
              ? 'netral'
              : product.stock <= 0
                ? 'merah'
                : product.stock <= LOW
                  ? 'kuning'
                  : 'hijau';
            return (
              <li key={String(product.id)} className="min-w-0">
                <Card className="flex h-full items-center gap-3 p-3">
                  <ProductPhoto
                    photo={product.photo}
                    category={nameOf.get(String(product.categoryId))}
                    className="size-[4.5rem] shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-snug">
                      {product.name}
                    </p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {[
                        nameOf.get(String(product.categoryId))?.name,
                        product.sku,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <b className="tabular-nums">{rp(product.price)}</b>
                      <StatusPill tone={tone} className="h-5 px-2 text-[11px]">
                        {!counted
                          ? 'Selalu ada'
                          : product.stock <= 0
                            ? 'Stok habis'
                            : `Stok ${product.stock} ${product.unit ?? ''}`}
                      </StatusPill>
                    </p>
                  </div>
                  {edit && (
                    <div className="flex shrink-0 flex-col">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        aria-label={`Ubah ${product.name}`}
                        onClick={() => setForm(product)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10 text-destructive hover:text-destructive"
                        aria-label={`Hapus ${product.name}`}
                        onClick={() => setRemove(product)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > shown && (
        <Button
          variant="outline"
          className="h-12 w-full"
          onClick={() => setShown((current) => current + STEP)}
        >
          Tampilkan lagi ({list.length - shown})
        </Button>
      )}
      {form && (
        <ProductForm
          product={form === 'baru' ? null : form}
          stock={stock}
          categories={categories}
          onClose={() => setForm(null)}
        />
      )}
      {manage && (
        <CategoryManager
          table="categories"
          title="Kategori produk"
          note={`Urutan di sini dipakai di ${where}.`}
          categories={categories}
          kitchen={kitchen}
          onClose={() => setManage(false)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.name}?`}
          note={`Produk hilang dari ${where} di semua outlet. Transaksi lama tidak berubah.`}
          done="Produk dihapus."
          onConfirm={() => dbDelete('products', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
      <CodeScanner
        open={camera}
        onClose={() => setCamera(false)}
        onScan={scan}
      />
    </div>
  );
}
