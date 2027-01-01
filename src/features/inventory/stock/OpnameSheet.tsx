import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  Loader2,
  Minus,
  PackageSearch,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import { dropOpname, finishOpname, saveCount, type Opname } from '@/data/stock';
import {
  lineGap,
  opnameLines,
  opnameSummary,
  type OpnameLine,
} from '@/domain/opname';
import { useDbQuery, type Category, type Product } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import ProductFinder, { matches } from './ProductFinder';

const VIEWS = [
  ['all', 'Semua'],
  ['todo', 'Belum dihitung'],
  ['gap', 'Selisih'],
] as const;
interface Props {
  opname: Opname;
  products: Product[];
  place: 'outlet' | 'catalog';
  editable: boolean;
  onClose: () => void;
}

/** Lembar hitung. Setiap hitungan langsung tersimpan, jadi bisa ditinggal dan dilanjutkan. */
export default function OpnameSheet({
  opname,
  products,
  place,
  editable,
  onClose,
}: Props) {
  const { authData } = usePermissions();
  const by = authData.name || authData.username || '-';
  const categories = useDbQuery<Category>('categories');
  const [text, setText] = useState('');
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('all');
  const [category, setCategory] = useState('');
  const [last, setLast] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'finish' | 'drop' | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const lines = useMemo(
    () => opnameLines(products, Object.values(opname.counts ?? {})),
    [products, opname.counts],
  );
  const byId = useMemo(
    () => new Map(products.map((p) => [String(p.id), p])),
    [products],
  );
  const s = opnameSummary(lines);
  const shown = lines.filter((l) => {
    const p = byId.get(l.productId)!;
    return (
      matches(p, text) &&
      (!category || String(p.categoryId) === category) &&
      (view === 'all' ||
        (view === 'todo' ? l.counted === null : lineGap(l) !== 0))
    );
  });
  // Scan beruntun lebih cepat dari balasan penyimpanan, jadi hitungan terbaru diingat di sini.
  const latest = useRef(new Map<string, number | null>());
  useEffect(() => {
    for (const l of lines)
      if (latest.current.get(l.productId) === l.counted)
        latest.current.delete(l.productId);
  }, [lines]);
  const current = (id: string) =>
    (latest.current.has(id)
      ? latest.current.get(id)
      : lines.find((l) => l.productId === id)?.counted) ?? 0;

  const count = (productId: string, counted: number | null) => {
    latest.current.set(productId, counted);
    const system = byId.get(productId)?.stock ?? 0;
    void saveCount(
      opname.id,
      productId,
      counted === null
        ? null
        : { productId, counted, system, at: new Date().toISOString(), by },
    ).catch((e) => {
      latest.current.delete(productId);
      toast.error((e as Error).message);
    });
  };
  const scanned = (p: Product) => {
    if (!editable) return;
    const id = String(p.id);
    const next = current(id) + 1;
    count(id, next);
    setLast(id);
    toast.success(`${p.name}: ${next}`, { id: 'hitung-opname' });
  };
  const finish = async () => {
    setBusy(true);
    try {
      await finishOpname(opname, lines, place, by, notes.trim());
      toast.success('Opname selesai. Stok sudah dibetulkan.');
      setConfirm(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          className="h-11 w-11 p-0"
          aria-label="Kembali"
          onClick={onClose}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">
            Opname {opname.outletName}
          </h2>
          <p className="text-sm text-muted-foreground">
            {s.counted} dari {s.total} barang dihitung
          </p>
        </div>
        {editable && (
          <>
            <Button
              variant="outline"
              className="h-12 text-destructive"
              onClick={() => setConfirm('drop')}
            >
              <Trash2 />
              Buang
            </Button>
            <Button
              className="h-12"
              disabled={!s.counted}
              onClick={() => setConfirm('finish')}
            >
              <CheckCheck />
              Selesaikan
            </Button>
          </>
        )}
      </header>
      <div
        role="progressbar"
        aria-valuenow={s.counted}
        aria-valuemax={s.total}
        aria-label="Kemajuan opname"
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full bg-primary transition-[width]"
          style={{ width: `${s.total ? (s.counted / s.total) * 100 : 0}%` }}
        />
      </div>
      <ProductFinder
        products={products}
        onPick={scanned}
        filter={text}
        onFilter={setText}
      />
      <div className="flex flex-wrap gap-2">
        <Segmented
          label="Saring hitungan"
          value={view}
          onChange={setView}
          options={VIEWS.map(([value, label]) => ({
            value,
            label,
            count:
              value === 'all'
                ? s.total
                : value === 'todo'
                  ? s.total - s.counted
                  : s.less + s.more,
          }))}
        />
        <SelectBox
          label="Saring kategori"
          className="sm:ml-auto sm:w-56"
          value={category}
          onChange={(value) => setCategory(value)}
          options={optionsOf(categories, 'Semua kategori')}
        />
      </div>
      {!shown.length ? (
        <EmptyState
          icon={PackageSearch}
          title={
            view === 'todo'
              ? 'Semua barang sudah dihitung'
              : view === 'gap'
                ? 'Belum ada selisih'
                : 'Barang tidak ditemukan'
          }
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
          {shown.map((l) => (
            <CountRow
              key={l.productId}
              line={l}
              active={last === l.productId}
              editable={editable}
              onCount={(n) => count(l.productId, n)}
            />
          ))}
        </ul>
      )}

      <Dialog
        open={confirm === 'finish'}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>Selesaikan opname?</DialogTitle>
            <DialogDescription>
              Stok dibetulkan sesuai selisih dan opname tidak bisa diubah lagi.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            {[
              ['Cocok', s.matched],
              ['Kurang', s.less],
              ['Lebih', s.more],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-muted p-3">
                <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
                <dt className="text-muted-foreground">{k}</dt>
              </div>
            ))}
          </dl>
          {(s.lossValue > 0 || s.gainValue > 0) && (
            <p className="text-sm">
              Nilai barang kurang <b>{rp(s.lossValue)}</b>
              {s.gainValue > 0 && (
                <>
                  , lebih <b>{rp(s.gainValue)}</b>
                </>
              )}{' '}
              menurut HPP.
            </p>
          )}
          {s.counted < s.total && (
            <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">
              {s.total - s.counted} barang belum dihitung. Stoknya tidak
              berubah.
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="opname-catatan">Catatan</Label>
            <Input
              id="opname-catatan"
              className="h-12 text-base"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button
            className="h-14 text-base"
            disabled={busy}
            onClick={() => void finish()}
          >
            {busy && <Loader2 className="animate-spin" />}Selesaikan dan
            betulkan stok
          </Button>
        </DialogContent>
      </Dialog>
      {confirm === 'drop' && (
        <ConfirmDialog
          title="Buang opname ini?"
          note={`${s.counted} hitungan akan hilang. Stok tidak berubah.`}
          action="Buang"
          onConfirm={() => dropOpname(opname.id).then(onClose)}
          onClose={() => setConfirm(null)}
        />
      )}
    </section>
  );
}

function CountRow({
  line: l,
  active,
  editable,
  onCount,
}: {
  line: OpnameLine;
  active: boolean;
  editable: boolean;
  onCount: (n: number | null) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active)
      row.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active, l.counted]);
  const gap = lineGap(l);
  const commit = () => {
    if (text === null) return;
    const next = /\d/.test(text) ? Math.min(digits(text), 999_999) : null;
    if (next !== l.counted) onCount(next);
    setText(null);
  };
  return (
    <li
      ref={row}
      className={cn(
        'flex flex-wrap items-center gap-3 p-3.5 text-sm',
        active && 'bg-primary/5',
      )}
    >
      <div className="min-w-36 flex-1">
        <p className="font-semibold">{l.productName}</p>
        <p className="text-muted-foreground">
          Di sistem {l.system} {l.unit}
        </p>
      </div>
      <span
        className={cn(
          'w-24 text-right font-semibold tabular-nums',
          l.counted === null
            ? 'font-normal text-muted-foreground'
            : gap < 0
              ? 'text-destructive'
              : gap > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400',
        )}
      >
        {l.counted === null
          ? 'Belum'
          : gap === 0
            ? 'Cocok'
            : gap > 0
              ? `Lebih ${gap}`
              : `Kurang ${-gap}`}
      </span>
      <div className="flex items-center rounded-xl border">
        <button
          type="button"
          aria-label={`Kurangi hitungan ${l.productName}`}
          disabled={!editable || !l.counted}
          className="grid size-11 place-items-center disabled:opacity-30"
          onClick={() => onCount(l.counted! - 1)}
        >
          <Minus className="size-4" />
        </button>
        <input
          aria-label={`Hitungan ${l.productName}`}
          inputMode="numeric"
          placeholder="-"
          readOnly={!editable}
          className="h-11 w-16 bg-transparent text-center text-base font-semibold tabular-nums outline-none focus:bg-accent"
          value={text ?? l.counted ?? ''}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <button
          type="button"
          aria-label={`Tambah hitungan ${l.productName}`}
          disabled={!editable}
          className="grid size-11 place-items-center disabled:opacity-30"
          onClick={() => onCount((l.counted ?? 0) + 1)}
        >
          <Plus className="size-4" />
        </button>
      </div>
    </li>
  );
}
