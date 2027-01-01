import { useEffect, useMemo, useRef, useState } from 'react';
import { ScanBarcode } from 'lucide-react';
import { toast } from 'sonner';
import { SearchField } from '@/components/ui/search-field';
import CodeScanner from '@/components/CodeScanner';
import type { Product } from '@/hooks/db-hooks';
import { useScanner } from '@/hooks/use-scanner';

export const findByCode = (products: Product[], code: string) => {
  const wanted = code.trim().toLowerCase();
  return products.find((p) =>
    [p.barcode, p.sku].some((c) => c && c.trim().toLowerCase() === wanted),
  );
};
export const matches = (p: Product, text: string) =>
  [p.name, p.sku, p.barcode].some((v) =>
    v?.toLowerCase().includes(text.trim().toLowerCase()),
  );

/** Cari barang lewat ketikan, scanner, atau kamera. Dipakai di stok masuk, keluar, dan opname. */
export default function ProductFinder({
  products,
  onPick,
  filter,
  onFilter,
}: {
  products: Product[];
  onPick: (p: Product) => void;
  filter?: string;
  onFilter?: (text: string) => void;
}) {
  const [own, setOwn] = useState('');
  const [camera, setCamera] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Di opname, teksnya menyaring daftar di bawahnya. Di form stok, hasilnya muncul sebagai pilihan.
  const suggests = !onFilter;
  const text = filter ?? own;
  const setText = onFilter ?? setOwn;
  const scan = (code: string) => {
    const product = findByCode(products, code);
    if (!product) {
      toast.error(`Kode ${code} tidak ada di outlet ini.`);
      return;
    }
    setText('');
    onPick(product);
  };
  useScanner(scan, !camera);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const found = useMemo(
    () =>
      suggests && open
        ? products.filter((p) => matches(p, text)).slice(0, 30)
        : [],
    [products, text, open, suggests],
  );
  const pick = (p: Product) => {
    setText('');
    setOpen(false);
    onPick(p);
  };
  return (
    <div ref={box} className="relative flex gap-2">
      <SearchField
        className="flex-1"
        label="Cari barang"
        placeholder="Cari nama, SKU, atau barcode"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(value) => {
          setText(value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key !== 'Enter') return;
          event.preventDefault();
          const only =
            findByCode(products, text) ??
            (found.length === 1 ? found[0] : undefined);
          if (only) pick(only);
        }}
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
      {suggests && open && (
        <ul className="absolute inset-x-0 top-full z-30 mt-2 max-h-80 divide-y overflow-y-auto rounded-xl border bg-popover shadow-lg">
          {found.map((p) => (
            <li key={String(p.id)}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm hover:bg-accent"
                onClick={() => pick(p)}
              >
                <span className="min-w-0 truncate font-medium">{p.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  Sisa {p.stock} {p.unit}
                </span>
              </button>
            </li>
          ))}
          {!found.length && (
            <li className="p-4 text-sm text-muted-foreground">
              Barang tidak ditemukan.
            </li>
          )}
        </ul>
      )}
      <CodeScanner
        open={camera}
        onClose={() => setCamera(false)}
        onScan={(code) => {
          setCamera(false);
          scan(code);
        }}
      />
    </div>
  );
}
