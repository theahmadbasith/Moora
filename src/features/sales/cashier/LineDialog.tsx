import { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { lineTotal, type CartVariant } from '@/domain/cart';
import { extraPrice, menuPrice } from '@/domain/channels';
import type { Product } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useCashier, type Line } from './use-cashier';

const QUICK_NOTES = [
  'Less sugar',
  'Less ice',
  'Tanpa es',
  'Panas',
  'Tidak pedas',
  'Dibungkus',
];

/** Dipakai untuk memilih varian menu baru dan mengubah baris di keranjang. */
export default function LineDialog({
  product,
  line,
  onClose,
}: {
  product: Product;
  line?: Line;
  onClose: () => void;
}) {
  const { add, replace, remove, prices } = useCashier();
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [variants, setVariants] = useState<CartVariant[]>(line?.variants ?? []);
  const [notes, setNotes] = useState(line?.notes ?? '');
  const [type, setType] = useState<'percentage' | 'nominal'>(
    line?.discountType ?? 'nominal',
  );
  const [value, setValue] = useState(line?.discountValue ?? 0);
  const groups = line?.locked ? [] : (product.variants ?? []);
  const missing = groups.find(
    (g) => g.required && !variants.some((v) => v.groupName === g.name),
  );

  const optionPrice = (
    groupName: string,
    option: { name: string; price: number },
  ) =>
    extraPrice(
      product.id,
      { groupName, optionName: option.name, price: option.price },
      prices,
    );

  const draft: Omit<Line, 'key'> = {
    product,
    qty,
    variants,
    notes: notes.trim(),
    discountType: value > 0 ? type : null,
    discountValue: value,
    locked: line?.locked,
  };
  const pick = (
    group: NonNullable<Product['variants']>[number],
    name: string,
    price: number,
  ) =>
    setVariants((all) => {
      const on = all.some(
        (v) => v.groupName === group.name && v.optionName === name,
      );
      const rest = all.filter(
        (v) =>
          v.groupName !== group.name ||
          (group.type !== 'single' && v.optionName !== name),
      );
      // Pilihan wajib tidak bisa dikosongkan, hanya diganti.
      if (on) return group.type === 'single' && group.required ? all : rest;
      return [
        ...rest,
        { groupName: group.name, optionName: name, price: Number(price) || 0 },
      ];
    });
  const addNote = (note: string) =>
    setNotes((n) =>
      n.toLowerCase().includes(note.toLowerCase())
        ? n
        : [n.trim(), note].filter(Boolean).join(', '),
    );
  const save = () => {
    if (line ? replace(line.key, draft) : add(draft)) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b p-5 pr-12 text-left">
          <DialogTitle>{product.name}</DialogTitle>
          <DialogDescription>
            {line?.locked
              ? `${rp(product.price)}, harga saat pesanan dibuat`
              : rp(menuPrice(product, prices))}
            {line &&
              variants.length > 0 &&
              line.locked &&
              `. ${variants.map((v) => v.optionName).join(', ')}`}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {groups.map((g) => (
            <fieldset key={g.name}>
              <legend className="mb-2 text-sm font-semibold">
                {g.name}{' '}
                <span className="font-normal text-muted-foreground">
                  {g.required ? 'wajib' : 'opsional'}
                  {g.type !== 'single' && ', boleh lebih dari satu'}
                </span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {g.options.map((o) => {
                  const on = variants.some(
                    (v) => v.groupName === g.name && v.optionName === o.name,
                  );
                  return (
                    <button
                      key={o.name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pick(g, o.name, o.price)}
                      className={cn(
                        'flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-medium',
                        on
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'hover:bg-accent',
                      )}
                    >
                      <span>{o.name}</span>
                      {optionPrice(g.name, o) > 0 && (
                        <span className="shrink-0 text-xs">
                          +{rp(optionPrice(g.name, o))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <div>
            <Label htmlFor="catatan-menu" className="mb-2 block font-semibold">
              Catatan
            </Label>
            <Input
              id="catatan-menu"
              value={notes}
              maxLength={120}
              placeholder="Misalnya gula sedikit"
              className="h-12 text-base"
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK_NOTES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => addNote(n)}
                  className="h-9 rounded-full border px-3 text-xs font-medium hover:bg-accent"
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="potongan-menu" className="mb-2 block font-semibold">
              Potongan untuk menu ini
            </Label>
            <AmountField
              id="potongan-menu"
              label="Potongan untuk menu ini"
              type={type}
              value={value}
              onChange={(unit, amount) => {
                setType(unit);
                setValue(amount);
              }}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 border-t p-4">
          {line && (
            <Button
              type="button"
              variant="outline"
              className="h-12 w-12 shrink-0 p-0 text-destructive"
              aria-label={`Hapus ${product.name}`}
              onClick={() => {
                remove(line.key);
                onClose();
              }}
            >
              <Trash2 className="!size-5" />
            </Button>
          )}
          <div className="flex shrink-0 items-center rounded-lg border">
            <button
              type="button"
              aria-label="Kurangi"
              disabled={qty <= 1}
              onClick={() => setQty(qty - 1)}
              className="grid h-12 w-11 place-items-center disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <input
              aria-label="Jumlah"
              inputMode="numeric"
              value={qty || ''}
              onChange={(e) => setQty(Math.min(999, digits(e.target.value)))}
              onBlur={() => setQty((q) => q || 1)}
              className="h-12 w-10 bg-transparent text-center text-base font-bold tabular-nums outline-none"
            />
            <button
              type="button"
              aria-label="Tambah"
              onClick={() => setQty(Math.min(999, qty + 1))}
              className="grid h-12 w-11 place-items-center"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <Button
            type="button"
            className="h-12 min-w-0 flex-1 text-base"
            disabled={!!missing || !qty}
            onClick={save}
          >
            <span className="truncate">
              {missing
                ? `Pilih ${missing.name}`
                : `${line ? 'Simpan' : 'Tambah'} ${rp(lineTotal({ ...draft, key: '' }, prices))}`}
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
