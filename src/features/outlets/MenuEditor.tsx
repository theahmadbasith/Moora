import { useMemo, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import type { MenuRow } from '@/data/accounts';
import type { Outlet, Product } from '@/hooks/db-hooks';
import { cldThumb } from '@/lib/cld';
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

const blank = (productId: string): MenuRow => ({
  productId,
  isActive: false,
  price: null,
  stock: 0,
  minStock: 0,
});
const onlyDigits = (text: string): string => text.replace(/\D/g, '');

/** Memilih produk yang dijual outlet, beserta harga dan stoknya sendiri. */
export default function MenuEditor({
  products,
  rows,
  onChange,
  existing,
  copySources,
  onCopy,
}: Props) {
  const [search, setSearch] = useState('');
  const [copying, setCopying] = useState(false);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return words
      ? products.filter((product) =>
          `${product.name} ${product.sku ?? ''}`.toLowerCase().includes(words),
        )
      : products;
  }, [products, search]);
  const activeCount = products.filter(
    (product) => rows.get(String(product.id))?.isActive,
  ).length;

  const patch = (id: string, change: Partial<MenuRow>) => {
    const next = new Map(rows);
    next.set(id, { ...(rows.get(id) ?? blank(id)), ...change });
    onChange(next);
  };
  const setAll = (isActive: boolean) => {
    const next = new Map(rows);
    for (const product of shown) {
      const id = String(product.id);
      next.set(id, { ...(rows.get(id) ?? blank(id)), isActive });
    }
    onChange(next);
  };
  const copyFrom = async (outletId: string) => {
    setCopying(true);
    try {
      await onCopy(outletId);
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField
          className="flex-1"
          label="Cari produk"
          placeholder="Cari produk"
          value={search}
          onChange={setSearch}
        />
        {copySources.length > 0 && (
          <SelectBox
            label="Salin menu dari outlet"
            className="sm:w-60"
            placeholder={copying ? 'Menyalin...' : 'Salin menu dari outlet'}
            disabled={copying}
            value=""
            onChange={(id) => void copyFrom(id)}
            options={optionsOf(copySources)}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-sm text-muted-foreground">
          {activeCount} dari {products.length} produk dijual di sini
        </p>
        <div className="-mx-2 flex">
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-2.5 text-primary"
            onClick={() => setAll(true)}
          >
            Aktifkan semua
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-2.5"
            onClick={() => setAll(false)}
          >
            Matikan semua
          </Button>
        </div>
      </div>

      {!shown.length ? (
        <EmptyState
          icon={PackageSearch}
          title={
            products.length
              ? 'Produk tidak ditemukan'
              : 'Belum ada produk untuk merek ini'
          }
          note={
            products.length
              ? 'Coba kata lain.'
              : 'Tambahkan dulu di Daftar Produk.'
          }
        />
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {shown.map((product) => {
            const id = String(product.id);
            return (
              <MenuItem
                key={id}
                product={product}
                row={rows.get(id)}
                known={existing.has(id)}
                onPatch={(change) => patch(id, change)}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MenuItem({
  product,
  row,
  known,
  onPatch,
}: {
  product: Product;
  row?: MenuRow;
  known: boolean;
  onPatch: (change: Partial<MenuRow>) => void;
}) {
  const active = !!row?.isActive;
  const counted = product.trackStock !== false;
  return (
    <li className="p-3.5 sm:flex sm:items-center sm:gap-4">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        {product.photo ? (
          <img
            src={cldThumb(product.photo)}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn(
              'size-11 shrink-0 rounded-lg bg-muted object-cover',
              !active && 'opacity-50 grayscale',
            )}
          />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-lg bg-muted text-sm font-bold text-muted-foreground',
              !active && 'opacity-50',
            )}
          >
            {product.name.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-sm font-semibold',
              !active && 'text-muted-foreground',
            )}
          >
            {product.name}
          </span>
          <span className="block text-[13px] text-muted-foreground">
            Harga katalog Rp {Number(product.price).toLocaleString('id-ID')}
          </span>
        </span>
        <Switch
          checked={active}
          onCheckedChange={(value) => onPatch({ isActive: value })}
          aria-label={`Jual ${product.name}`}
        />
      </label>
      {active && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-0 sm:w-[21rem]">
          <NumberField
            label="Harga outlet"
            placeholder={Number(product.price).toLocaleString('id-ID')}
            value={row?.price == null ? '' : row.price.toLocaleString('id-ID')}
            onChange={(text) =>
              onPatch({ price: text === '' ? null : Number(text) })
            }
          />
          <NumberField
            label={known ? 'Stok saat ini' : 'Stok awal'}
            placeholder="Tanpa stok"
            disabled={!counted || known}
            value={counted ? String(row?.stock ?? 0) : ''}
            onChange={(text) => onPatch({ stock: Number(text) })}
          />
          <NumberField
            label="Batas menipis"
            disabled={!counted}
            value={counted ? String(row?.minStock ?? 0) : ''}
            onChange={(text) => onPatch({ minStock: Number(text) })}
          />
        </div>
      )}
    </li>
  );
}

interface NumberFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (digits: string) => void;
}

function NumberField({ label, value, onChange, ...rest }: NumberFieldProps) {
  return (
    <label className="text-xs font-medium text-muted-foreground">
      <span className="mb-1 block truncate">{label}</span>
      <Input
        inputMode="numeric"
        autoComplete="off"
        className="h-11 px-2.5 text-foreground"
        value={value}
        onChange={(event) => onChange(onlyDigits(event.target.value))}
        {...rest}
      />
    </label>
  );
}
