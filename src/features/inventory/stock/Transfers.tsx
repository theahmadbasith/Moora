import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Stepper } from '@/components/ui/stepper';
import { Card, EmptyState } from '@/components/ui/surface';
import { transferStock, type Transfer } from '@/data/back-office';
import { useStock } from '@/data/stock';
import { useDbQuery, type Outlet, type Product } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import ProductFinder from './ProductFinder';

const when = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Barang yang dipindahkan dari satu outlet ke outlet lain. */
export default function Transfers() {
  const edit = usePermissions().canEdit('stockIn');
  const rows = useDbQuery<Transfer>('stockTransfers');
  const outlets = useDbQuery<Outlet>('outlets');
  const [form, setForm] = useState(false);
  const nameOf = (id: string) =>
    outlets.find((o) => String(o.id) === id)?.name ?? 'Outlet dihapus';
  const list = useMemo(
    () => [...rows].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200),
    [rows],
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Stok outlet asal berkurang dan outlet tujuan bertambah sekaligus.
        </p>
        {edit && (
          <Button className="h-12 max-sm:w-full" onClick={() => setForm(true)}>
            <Plus />
            Pindahkan stok
          </Button>
        )}
      </div>
      {!list.length ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Belum ada mutasi"
          note="Pindahkan barang saat satu outlet kelebihan dan outlet lain kekurangan."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((row) => (
            <Card key={row.id} className="p-4">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {nameOf(row.fromOutletId)}
                <ArrowRight aria-label="ke" className="size-4 text-primary" />
                {nameOf(row.toOutletId)}
              </p>
              <p className="text-sm text-muted-foreground">
                {when.format(new Date(row.date))}, {row.by}
              </p>
              <ul className="mt-3 divide-y border-t text-sm">
                {row.lines.map((line) => (
                  <li
                    key={line.productId}
                    className="flex justify-between gap-3 py-2"
                  >
                    <span className="min-w-0 truncate">{line.name}</span>
                    <b className="shrink-0 tabular-nums">{line.quantity}</b>
                  </li>
                ))}
              </ul>
              {row.notes && (
                <p className="border-t pt-2 text-sm">{row.notes}</p>
              )}
            </Card>
          ))}
        </div>
      )}
      {form && (
        <TransferForm
          outlets={outlets.filter((o) => o.isActive !== false)}
          onClose={() => setForm(false)}
        />
      )}
    </div>
  );
}

function TransferForm({
  outlets,
  onClose,
}: {
  outlets: Outlet[];
  onClose: () => void;
}) {
  const { authData } = usePermissions();
  const [from, setFrom] = useState(String(outlets[0]?.id ?? ''));
  const [to, setTo] = useState('');
  const [lines, setLines] = useState<{ product: Product; qty: number }[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const source = useStock(from);
  const target = useStock(to);
  const products = useMemo(() => {
    const there = new Set(target.products.map((p) => String(p.id)));
    return source.products.filter(
      (p) => p.trackStock !== false && (!to || there.has(String(p.id))),
    );
  }, [source.products, target.products, to]);
  const leftOf = (product: Product) =>
    products.find((p) => p.id === product.id)?.stock ?? 0;

  const problem = (): string | null => {
    if (!from || !to) return 'Pilih outlet asal dan tujuan.';
    if (from === to) return 'Outlet asal dan tujuan harus berbeda.';
    if (source.place !== 'outlet' || target.place !== 'outlet')
      return 'Atur menu dan stok sendiri di kedua outlet dulu, lewat Merek & Outlet.';
    if (!lines.length) return 'Tambahkan barang dulu.';
    if (lines.length > 200) return 'Paling banyak 200 barang sekali pindah.';
    const over = lines.find((l) => l.qty > leftOf(l.product));
    if (over)
      return `${over.product.name} hanya tersisa ${leftOf(over.product)}.`;
    return null;
  };
  const save = async () => {
    const wrong = problem();
    if (wrong) return void toast.error(wrong);
    setBusy(true);
    try {
      await transferStock({
        fromOutletId: from,
        toOutletId: to,
        lines: lines.map(({ product, qty }) => ({
          productId: String(product.id),
          name: product.name,
          quantity: qty,
        })),
        by: authData.name || authData.username || '-',
        notes: notes.trim(),
      });
      toast.success(`${lines.length} barang dipindahkan.`);
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const choose = (set: (id: string) => void) => (id: string) => {
    set(id);
    setLines([]);
  };

  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>Pindahkan stok</DialogTitle>
          <DialogDescription>
            Hanya barang yang dijual di kedua outlet yang bisa dipindahkan.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Dari">
            <SelectBox
              label="Outlet asal"
              value={from}
              onChange={choose(setFrom)}
              options={optionsOf(outlets)}
            />
          </Field>
          <Field label="Ke">
            <SelectBox
              label="Outlet tujuan"
              placeholder="Pilih outlet"
              value={to}
              onChange={choose(setTo)}
              options={optionsOf(outlets.filter((o) => String(o.id) !== from))}
            />
          </Field>
        </div>
        {to && (
          <ProductFinder
            products={products}
            onPick={(product) =>
              setLines((now) =>
                now.some((l) => l.product.id === product.id)
                  ? now.map((l) =>
                      l.product.id === product.id
                        ? { ...l, qty: l.qty + 1 }
                        : l,
                    )
                  : [{ product, qty: 1 }, ...now],
              )
            }
          />
        )}
        {!!lines.length && (
          <ul className="divide-y rounded-xl border">
            {lines.map(({ product, qty }) => (
              <li
                key={product.id}
                className="flex flex-wrap items-center gap-2 p-3"
              >
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{product.name}</b>
                  <span className="text-xs text-muted-foreground">
                    Sisa {leftOf(product)}
                  </span>
                </span>
                <Stepper
                  name={product.name}
                  value={qty}
                  onChange={(next) =>
                    setLines((now) =>
                      now.map((l) =>
                        l.product.id === product.id ? { ...l, qty: next } : l,
                      ),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-destructive"
                  aria-label={`Buang ${product.name}`}
                  onClick={() =>
                    setLines((now) =>
                      now.filter((l) => l.product.id !== product.id),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Field label="Catatan" htmlFor="transfer-note">
          <Input
            id="transfer-note"
            maxLength={200}
            className="h-12 text-base"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <Button className="h-12 text-base" disabled={busy} onClick={save}>
          {busy && <Loader2 className="animate-spin" />}Pindahkan
        </Button>
      </DialogContent>
    </Dialog>
  );
}
