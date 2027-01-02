import {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PackageSearch, ScanBarcode, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { EmptyState } from '@/components/ui/surface';
import { channelName, menuPrice, soldIn } from '@/domain/channels';
import type { Category, Product } from '@/hooks/db-hooks';
import { useScanner } from '@/hooks/use-scanner';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import CodeScanner from '@/components/CodeScanner';
import ProductPhoto from '@/components/ProductPhoto';
import { useCashier } from './use-cashier';

/** Bunyi pendek agar kasir tidak perlu melihat layar saat memindai. */
const beep = typeof Audio === 'undefined' ? null : new Audio('/beep.mp3');
const play = () => {
  if (beep) {
    beep.currentTime = 0;
    beep.play().catch(() => {});
  }
};

const Tile = memo(function Tile({
  product,
  price,
  before,
  category,
  left,
  qty,
  onPick,
}: {
  product: Product;
  price: number;
  /** Harga biasa, diisi saat harga terjadwal berlaku. */
  before?: number;
  category?: Category;
  left: number;
  qty: number;
  onPick: (p: Product) => void;
}) {
  const out = left <= 0 && qty === 0;
  return (
    <button
      type="button"
      disabled={out}
      onClick={() => onPick(product)}
      data-product={product.id}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-transform active:scale-[0.97]',
        qty > 0 && 'border-primary ring-1 ring-primary',
        out && 'opacity-55',
      )}
    >
      <ProductPhoto
        photo={product.photo}
        category={category}
        className="aspect-[4/3] w-full"
      />
      <span className="flex flex-1 flex-col gap-1 p-2.5">
        <span className="line-clamp-2 text-sm font-semibold leading-snug">
          {product.name}
        </span>
        <span className="mt-auto flex items-baseline justify-between gap-2">
          <span className="min-w-0">
            {before !== undefined && before > price && (
              <s className="block text-xs text-muted-foreground">
                {rp(before)}
              </s>
            )}
            <span className="text-sm font-bold text-primary">{rp(price)}</span>
          </span>
          {left !== Infinity && (
            <span
              className={cn(
                'text-xs tabular-nums',
                left <= 5
                  ? 'font-semibold text-red-700 dark:text-red-400'
                  : 'text-muted-foreground',
              )}
            >
              {out ? 'Habis' : `Sisa ${Math.max(0, left)}`}
            </span>
          )}
        </span>
      </span>
      {qty > 0 && (
        <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-primary px-2 text-sm font-bold text-primary-foreground shadow">
          {qty}
        </span>
      )}
    </button>
  );
});

export default function Catalog({
  onPick,
  scanning,
}: {
  onPick: (product: Product) => void;
  scanning: boolean;
}) {
  const {
    menu: all,
    menuLoading,
    categories,
    prices,
    leftOf,
    draft,
    outlet,
    outlets,
    chooseOutlet,
  } = useCashier();
  // Saat mencatat pesanan ojek online, yang tampil hanya menu yang dijual di aplikasinya.
  const menu = useMemo(
    () => all.filter((product) => soldIn(product.id, prices)),
    [all, prices],
  );
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [camera, setCamera] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const text = useDeferredValue(search.trim().toLowerCase());

  const order = useMemo(
    () => new Map(categories.map((c, i) => [String(c.id), i])),
    [categories],
  );
  const byId = useMemo(
    () =>
      new Map(categories.map((category) => [String(category.id), category])),
    [categories],
  );
  const used = useMemo(
    () =>
      categories.filter((c) =>
        menu.some((p) => String(p.categoryId) === String(c.id)),
      ),
    [categories, menu],
  );
  const shown = useMemo(
    () =>
      menu
        .filter((p) =>
          text
            ? `${p.name} ${p.sku ?? ''} ${p.barcode ?? ''}`
                .toLowerCase()
                .includes(text)
            : !category || String(p.categoryId) === category,
        )
        .sort(
          (a, b) =>
            (order.get(String(a.categoryId)) ?? 999) -
              (order.get(String(b.categoryId)) ?? 999) ||
            a.name.localeCompare(b.name),
        ),
    [menu, text, category, order],
  );

  const findCode = (code: string) => {
    const wanted = code.trim().toLowerCase();
    return menu.find(
      (p) =>
        String(p.barcode ?? '').toLowerCase() === wanted ||
        String(p.sku ?? '').toLowerCase() === wanted,
    );
  };
  const scan = (code: string) => {
    const product = findCode(code);
    if (product) {
      play();
      onPick(product);
    } else
      toast.error(
        `Kode ${code} tidak ada di menu ${channelName(draft.channel) ?? 'outlet ini'}.`,
      );
  };
  useScanner(scan, scanning && !camera);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const product =
      findCode(search) ?? (shown.length === 1 ? shown[0] : undefined);
    if (product) {
      onPick(product);
      setSearch('');
    } else if (search.trim() && !shown.length)
      toast.error('Menu tidak ditemukan.');
  };

  return (
    <section
      aria-label="Daftar menu"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 sm:gap-3"
    >
      <form onSubmit={submit} className="flex shrink-0 gap-2">
        <SearchField
          ref={box}
          id="cari-menu"
          className="flex-1"
          label="Cari menu"
          placeholder="Cari nama, SKU, atau barcode"
          value={search}
          onChange={setSearch}
          end={
            <button
              type="button"
              aria-label="Pindai dengan kamera"
              className="grid size-10 place-items-center rounded-lg text-primary hover:bg-accent"
              onClick={() => setCamera(true)}
            >
              <ScanBarcode className="size-5" />
            </button>
          }
        />
      </form>
      <div
        role="tablist"
        aria-label="Kategori"
        className="scrollbar-hide flex shrink-0 gap-2 overflow-x-auto"
      >
        {[{ id: '', name: 'Semua', icon: '' }, ...used].map((c) => {
          const active = !text && category === String(c.id);
          return (
            <button
              key={String(c.id)}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(String(c.id));
                setSearch('');
              }}
              className={cn(
                'h-11 shrink-0 rounded-full border px-4 text-sm font-medium',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card hover:bg-accent',
              )}
            >
              {c.icon && (
                <span aria-hidden="true" className="mr-1.5">
                  {c.icon}
                </span>
              )}
              {c.name}
            </button>
          );
        })}
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-24 pt-0.5 md:pb-2">
        {menuLoading ? (
          <div
            aria-label="Memuat menu"
            className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 sm:gap-3"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <div
                key={i}
                className="aspect-[3/4] animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : shown.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 sm:gap-3">
            {shown.map((p) => (
              <Tile
                key={p.id}
                product={p}
                price={menuPrice(p, prices)}
                before={draft.channel ? undefined : p.normalPrice}
                category={byId.get(String(p.categoryId))}
                left={leftOf(p.id!)}
                qty={draft.lines
                  .filter((l) => String(l.product.id) === String(p.id))
                  .reduce((n, l) => n + l.qty, 0)}
                onPick={onPick}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={outlet ? PackageSearch : Store}
            title={
              !outlet
                ? 'Pilih outlet dulu'
                : text
                  ? 'Menu tidak ditemukan'
                  : 'Outlet ini belum punya menu'
            }
            note={
              !outlet
                ? 'Menu, harga, dan stoknya berbeda di tiap outlet.'
                : text
                  ? `Tidak ada yang cocok dengan "${search.trim()}".`
                  : 'Admin menambahkannya di Outlet & Akun, lalu Atur outlet.'
            }
            action={
              !outlet &&
              outlets.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {outlets.map((item) => (
                    <Button
                      key={item.id}
                      variant="outline"
                      className="h-12"
                      onClick={() => chooseOutlet(String(item.id))}
                    >
                      <Store />
                      {item.name}
                    </Button>
                  ))}
                </div>
              )
            }
          />
        )}
      </div>
      <CodeScanner
        open={camera}
        onClose={() => setCamera(false)}
        onScan={(code) => {
          setCamera(false);
          scan(code);
        }}
      />
    </section>
  );
}
