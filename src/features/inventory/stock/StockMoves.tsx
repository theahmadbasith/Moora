import { useMemo, useState } from 'react';
import { PackageMinus, PackagePlus, Plus, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import { removeStock } from '@/data/stock';
import {
  useDbTable,
  useDbQuery,
  type Outlet,
  type Product,
  type Supplier,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import StockForm, { REASONS } from './StockForm';

interface Move {
  id: string;
  productId: string;
  outletId?: string | null;
  supplierId?: string;
  quantity: number;
  buyPrice?: number;
  totalPrice?: number;
  reason?: string;
  notes?: string;
  date: string;
  by?: string;
  stockPlace?: 'outlet' | 'catalog';
}
const STEP = 50;
const day = (v: string) =>
  new Date(v).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const clock = (v: string) =>
  new Date(v).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

/** Riwayat stok masuk atau keluar. */
export default function StockMoves({ kind }: { kind: 'in' | 'out' }) {
  const incoming = kind === 'in';
  const { rows, loading } = useDbTable<Move>(
    incoming ? 'stockIns' : 'stockOuts',
  );
  const names = useNames();
  const { canEdit } = usePermissions();
  const editable = canEdit(incoming ? 'stockIn' : 'stockOut');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [outletId, setOutletId] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [removing, setRemoving] = useState<Move | null>(null);

  const list = useMemo(() => {
    const word = text.trim().toLowerCase();
    return rows
      .filter(
        (m) =>
          (!outletId || String(m.outletId) === outletId) &&
          (!group || String(incoming ? m.supplierId : m.reason) === group) &&
          (!word ||
            names.product(m.productId).toLowerCase().includes(word) ||
            m.notes?.toLowerCase().includes(word)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, text, group, outletId, names, incoming]);
  const days = useMemo(() => {
    const map = new Map<string, Move[]>();
    for (const m of list.slice(0, limit))
      map.set(day(m.date), [...(map.get(day(m.date)) ?? []), m]);
    return [...map];
  }, [list, limit]);

  if (adding) return <StockForm kind={kind} onDone={() => setAdding(false)} />;
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:flex">
        <SearchField
          className="col-span-2 lg:flex-1"
          label="Cari catatan stok"
          placeholder="Cari barang atau catatan"
          value={text}
          onChange={setText}
        />
        {names.outlets.length > 1 && (
          <SelectBox
            label="Saring outlet"
            className="lg:w-48"
            value={outletId}
            onChange={setOutletId}
            options={optionsOf(names.outlets, 'Semua outlet')}
          />
        )}
        <SelectBox
          label={incoming ? 'Saring supplier' : 'Saring alasan'}
          className="lg:w-48"
          value={group}
          onChange={setGroup}
          options={
            incoming
              ? optionsOf(names.suppliers, 'Semua supplier')
              : [
                  { value: '', label: 'Semua alasan' },
                  ...REASONS.map((item) => ({ value: item, label: item })),
                ]
          }
        />
        {editable && (
          <Button
            className={cn(
              'h-12',
              names.outlets.length > 1 && 'max-lg:col-span-2',
            )}
            onClick={() => setAdding(true)}
          >
            <Plus />
            {incoming ? 'Stok masuk' : 'Stok keluar'}
          </Button>
        )}
      </div>
      {loading ? (
        <div
          aria-label="Memuat catatan stok"
          className="h-60 animate-pulse rounded-2xl bg-muted"
        />
      ) : !list.length ? (
        <EmptyState
          icon={incoming ? PackagePlus : PackageMinus}
          title={
            rows.length
              ? 'Tidak ada catatan yang cocok'
              : incoming
                ? 'Belum ada stok masuk'
                : 'Belum ada stok keluar'
          }
          note={
            rows.length
              ? 'Ubah pencarian atau saringannya.'
              : incoming
                ? 'Catat belanja barang supaya stok dan HPP ikut dihitung.'
                : 'Catat barang rusak, hilang, atau dipakai sendiri di sini.'
          }
        />
      ) : (
        days.map(([label, moves]) => (
          <div key={label}>
            <h3 className="mb-2 flex justify-between px-1 text-sm font-medium text-muted-foreground">
              <span>{label}</span>
              {incoming && (
                <span className="tabular-nums">
                  {rp(moves.reduce((n, m) => n + (m.totalPrice ?? 0), 0))}
                </span>
              )}
            </h3>
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
              {moves.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-3 p-3.5 text-sm"
                >
                  <b
                    className={cn(
                      'w-16 shrink-0 text-base tabular-nums',
                      incoming
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-destructive',
                    )}
                  >
                    {incoming ? '+' : '-'}
                    {m.quantity.toLocaleString('id-ID')}
                  </b>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {names.product(m.productId)}
                    </p>
                    <p className="text-muted-foreground">
                      {[
                        clock(m.date),
                        names.outlets.length > 1 && names.outlet(m.outletId),
                        incoming ? names.supplier(m.supplierId) : m.reason,
                        m.by,
                        m.notes,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  {incoming && !!m.totalPrice && (
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{rp(m.totalPrice)}</p>
                      <p className="text-muted-foreground">
                        @ {rp(m.buyPrice)}
                      </p>
                    </div>
                  )}
                  {editable && (
                    <Button
                      variant="ghost"
                      className="h-11 w-11 shrink-0 p-0 text-muted-foreground"
                      aria-label={`Hapus catatan ${names.product(m.productId)}`}
                      onClick={() => setRemoving(m)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      {list.length > limit && (
        <Button
          variant="outline"
          className="h-12 w-full"
          onClick={() => setLimit(limit + STEP)}
        >
          Tampilkan lagi
        </Button>
      )}
      {removing && (
        <ConfirmDialog
          title="Hapus catatan ini?"
          note={`Stok ${names.product(removing.productId)} akan ${incoming ? 'berkurang' : 'bertambah'} ${removing.quantity}.${incoming ? ' HPP tidak ikut dihitung ulang.' : ''}`}
          done="Catatan dihapus dan stok dikembalikan."
          onConfirm={() => removeStock(kind, removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

function useNames() {
  const products = useDbQuery<Product>('products');
  const suppliers = useDbQuery<Supplier>('suppliers');
  const outlets = useDbQuery<Outlet>('outlets');
  return useMemo(() => {
    const map = (rows: { id?: string | number; name: string }[]) =>
      new Map(rows.map((r) => [String(r.id), r.name]));
    const [p, s, o] = [map(products), map(suppliers), map(outlets)];
    return {
      outlets,
      suppliers,
      product: (id: unknown) => p.get(String(id)) ?? 'Produk terhapus',
      supplier: (id: unknown) => s.get(String(id)) ?? '',
      outlet: (id: unknown) => o.get(String(id)) ?? '',
    };
  }, [products, suppliers, outlets]);
}
