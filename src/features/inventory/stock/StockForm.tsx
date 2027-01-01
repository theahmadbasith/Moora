import { useState } from 'react';
import { ArrowLeft, Loader2, PackagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChoiceTiles } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Stepper } from '@/components/ui/stepper';
import { EmptyState } from '@/components/ui/surface';
import { recordStock, useStock, type StockEntry } from '@/data/stock';
import { useDbQuery, type Product, type Supplier } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import ProductFinder from './ProductFinder';
import { OutletSelect, useStockOutlet } from './use-stock-outlet';

export const REASONS = [
  'Rusak',
  'Hilang',
  'Kadaluarsa',
  'Retur ke Supplier',
  'Pemakaian Sendiri',
  'Lainnya',
];
interface Line {
  product: Product;
  qty: number;
  price: number;
}

/** Satu nota berisi banyak barang. Barang yang dipindai dua kali menambah jumlahnya. */
export default function StockForm({
  kind,
  onDone,
}: {
  kind: 'in' | 'out';
  onDone: () => void;
}) {
  const incoming = kind === 'in';
  const at = useStockOutlet();
  const { products: catalog } = useStock();
  const suppliers = useDbQuery<Supplier>('suppliers');
  const { authData } = usePermissions();
  const [lines, setLines] = useState<Line[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (id: unknown, patch: Partial<Line>) =>
    setLines((now) =>
      now.map((l) => (l.product.id === id ? { ...l, ...patch } : l)),
    );
  const add = (product: Product) =>
    setLines((now) => {
      const same = now.find((l) => l.product.id === product.id);
      // Harga awal dari HPP sekarang, karena itulah harga beli terakhir yang diketahui.
      return same
        ? now.map((l) => (l === same ? { ...l, qty: l.qty + 1 } : l))
        : [{ product, qty: 1, price: product.hpp || 0 }, ...now];
    });
  const left = (p: Product) =>
    at.products.find((x) => x.id === p.id)?.stock ?? 0;
  const over = lines.find((l) => !incoming && l.qty > left(l.product));
  const empty = lines.find((l) => l.qty < 1);
  const total = lines.reduce((n, l) => n + l.qty * l.price, 0);
  const problem = !at.outlet
    ? 'Belum ada outlet.'
    : !lines.length
      ? 'Tambahkan barang dulu.'
      : empty
        ? `Isi jumlah ${empty.product.name}.`
        : over
          ? `${over.product.name} hanya tersisa ${left(over.product)}.`
          : !incoming && !reason
            ? 'Pilih alasan stok keluar.'
            : '';

  const save = async () => {
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const common = {
        outletId: String(at.outlet!.id),
        stockPlace: at.place,
        notes: notes.trim(),
        by: authData.name || authData.username || '-',
      };
      await recordStock(
        kind,
        lines.map((l): StockEntry => {
          const productId = String(l.product.id);
          if (!incoming)
            return { ...common, productId, quantity: l.qty, reason };
          // HPP rata-rata memakai stok semua outlet, karena HPP berlaku untuk semua outlet.
          const stock = Math.max(
            0,
            catalog.find((p) => String(p.id) === productId)?.stock || 0,
          );
          const old = l.product.hpp || 0;
          const next =
            l.price > 0
              ? Math.round((stock * old + l.qty * l.price) / (stock + l.qty))
              : old;
          return {
            ...common,
            productId,
            quantity: l.qty,
            supplierId,
            buyPrice: l.price,
            totalPrice: l.qty * l.price,
            hpp: { old, next },
          };
        }),
      );
      toast.success(
        `${lines.length} barang dicatat ${incoming ? 'masuk' : 'keluar'}.`,
      );
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      <header className="flex items-center gap-3">
        <Button
          variant="outline"
          className="h-11 w-11 p-0"
          aria-label="Kembali"
          onClick={onDone}
        >
          <ArrowLeft />
        </Button>
        <h2 className="text-lg font-semibold">
          {incoming ? 'Catat stok masuk' : 'Catat stok keluar'}
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-3">
          <ProductFinder products={at.products} onPick={add} />
          {!lines.length && (
            <EmptyState
              icon={PackagePlus}
              title="Belum ada barang"
              note="Cari atau pindai barang untuk menambahkannya."
            />
          )}
          <ul className="space-y-2">
            {lines.map((l) => (
              <li
                key={String(l.product.id)}
                className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-card"
              >
                <div className="min-w-40 flex-1">
                  <p className="text-sm font-semibold">{l.product.name}</p>
                  <p
                    className={cn(
                      'text-sm text-muted-foreground',
                      !incoming &&
                        l.qty > left(l.product) &&
                        'text-destructive',
                    )}
                  >
                    Sisa {left(l.product)} {l.product.unit}
                  </p>
                </div>
                <Stepper
                  name={l.product.name}
                  value={l.qty}
                  onChange={(qty) => set(l.product.id, { qty })}
                />
                {incoming && (
                  <div className="relative w-36">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      aria-label={`Harga beli ${l.product.name}`}
                      inputMode="numeric"
                      placeholder="Harga beli"
                      className="h-11 pl-9 text-base tabular-nums"
                      value={l.price ? l.price.toLocaleString('id-ID') : ''}
                      onChange={(e) =>
                        set(l.product.id, {
                          price: Math.min(digits(e.target.value), 999_999_999),
                        })
                      }
                    />
                  </div>
                )}
                <Button
                  variant="ghost"
                  className="h-11 w-11 p-0 text-destructive"
                  aria-label={`Hapus ${l.product.name}`}
                  onClick={() => setLines(lines.filter((x) => x !== l))}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </div>
        <aside className="space-y-4 rounded-2xl border bg-card p-4 shadow-card lg:sticky lg:top-0">
          <OutletSelect
            {...at}
            onChoose={(id) => {
              at.choose(id);
              setLines([]);
            }}
          />
          {incoming ? (
            <div className="space-y-2">
              <Label htmlFor="stok-supplier">Supplier</Label>
              <SelectBox
                id="stok-supplier"
                label="Supplier"
                value={supplierId}
                onChange={(value) => setSupplierId(value)}
                options={optionsOf(suppliers, 'Tanpa supplier')}
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Alasan</Label>
              <ChoiceTiles
                label="Alasan"
                value={reason}
                onChange={setReason}
                options={REASONS.map((item) => ({ value: item, label: item }))}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="stok-catatan">Catatan</Label>
            <Input
              id="stok-catatan"
              className="h-12 text-base"
              maxLength={200}
              placeholder={incoming ? 'Nomor nota' : 'Opsional'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {incoming && total > 0 && (
            <p className="flex items-baseline justify-between border-t pt-3">
              <span className="text-sm text-muted-foreground">
                Total belanja
              </span>
              <b className="text-xl tabular-nums">{rp(total)}</b>
            </p>
          )}
          <Button
            className="h-14 w-full text-base"
            disabled={saving || !lines.length}
            onClick={() => void save()}
          >
            {saving && <Loader2 className="animate-spin" />}Simpan{' '}
            {lines.length > 0 && `${lines.length} barang`}
          </Button>
        </aside>
      </div>
    </section>
  );
}
