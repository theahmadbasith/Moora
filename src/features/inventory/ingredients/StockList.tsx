import { useState } from 'react';
import {
  CircleAlert,
  ClipboardCheck,
  Milk,
  MoreHorizontal,
  Pencil,
  Plus,
  ShoppingBasket,
  Trash2,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import {
  Card,
  EmptyState,
  StatCard,
  StatGrid,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import {
  amountText,
  packsToBuy,
  unitCost,
  type Ingredient,
  type IngredientStock,
  type MoveKind,
  type Recipe,
  type StockState,
} from '@/domain/ingredient';
import { dbDelete } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import IngredientForm from './IngredientForm';
import MoveDialog from './MoveDialog';

const STATE: Record<StockState, { label: string; tone: Tone }> = {
  belum: { label: 'Belum dihitung', tone: 'netral' },
  lama: { label: 'Hitung ulang', tone: 'kuning' },
  habis: { label: 'Habis', tone: 'merah' },
  menipis: { label: 'Menipis', tone: 'kuning' },
  aman: { label: 'Cukup', tone: 'hijau' },
};
/** Yang paling perlu ditangani di atas. */
const ORDER: StockState[] = ['habis', 'menipis', 'lama', 'belum', 'aman'];
const COVER = 7;

interface Props {
  stock: IngredientStock[];
  recipes: Recipe[];
  outlet: { id: string; name: string };
  edit: boolean;
  readsSales: boolean;
}

/** Sisa bahan di satu outlet beserta tombol untuk mencatatnya. */
export default function StockList({
  stock,
  recipes,
  outlet,
  edit,
  readsSales,
}: Props) {
  const [text, setText] = useState('');
  const [show, setShow] = useState<'semua' | 'perhatian'>('semua');
  const [form, setForm] = useState<{ ingredient: Ingredient | null } | null>(
    null,
  );
  const [move, setMove] = useState<{
    row: IngredientStock;
    kind: MoveKind;
  } | null>(null);
  const [remove, setRemove] = useState<Ingredient | null>(null);

  const word = text.trim().toLowerCase();
  const urgent = stock.filter((row) => row.state !== 'aman');
  const list = (show === 'perhatian' ? urgent : stock)
    .filter((row) => !word || row.ingredient.name.toLowerCase().includes(word))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const value = stock.reduce(
    (total, row) =>
      total + Math.max(0, row.left ?? 0) * unitCost(row.ingredient),
    0,
  );
  const shopping = stock.reduce(
    (total, row) => total + packsToBuy(row, COVER) * row.ingredient.packPrice,
    0,
  );
  const used = remove
    ? recipes.filter((recipe) =>
        [
          ...recipe.items,
          ...(recipe.variants ?? []).flatMap((variant) => variant.items),
        ].some((item) => item.ingredientId === remove.id),
      ).length
    : 0;

  return (
    <div className="space-y-4">
      {stock.length > 0 && (
        <StatGrid>
          <StatCard
            icon={Wallet}
            label="Nilai bahan"
            value={rp(value)}
            note="Dari harga beli terakhir"
          />
          <StatCard
            icon={TriangleAlert}
            tone="merah"
            label="Habis atau menipis"
            value={
              stock.filter((row) => ['habis', 'menipis'].includes(row.state))
                .length
            }
            note={`Dari ${stock.length} bahan`}
          />
          <StatCard
            icon={ShoppingBasket}
            tone="kuning"
            label={`Belanja ${COVER} hari`}
            value={rp(shopping)}
            note="Dari pemakaian dua minggu"
          />
        </StatGrid>
      )}
      {!readsSales && (
        <p className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Akun ini tidak bisa melihat penjualan, jadi sisa bahan di sini belum
          dikurangi pemakaiannya.
        </p>
      )}
      <div className="flex gap-2 max-sm:flex-wrap">
        <SearchField
          className="min-w-0 flex-1"
          label="Cari bahan"
          placeholder="Cari bahan"
          value={text}
          onChange={setText}
        />
        {edit && (
          <Button
            className="h-12"
            aria-label="Tambah bahan"
            onClick={() => setForm({ ingredient: null })}
          >
            <Plus />
            <span className="max-sm:hidden">Tambah bahan</span>
          </Button>
        )}
      </div>
      {stock.length > 0 && (
        <Segmented
          label="Bahan yang ditampilkan"
          value={show}
          onChange={setShow}
          options={[
            { value: 'semua', label: 'Semua', count: stock.length },
            {
              value: 'perhatian',
              label: 'Perlu perhatian',
              count: urgent.length,
            },
          ]}
        />
      )}
      {!list.length ? (
        <EmptyState
          icon={Milk}
          title={stock.length ? 'Tidak ada bahan di sini' : 'Belum ada bahan'}
          note={
            stock.length
              ? 'Coba nama lain atau tampilkan semua bahan.'
              : 'Tambahkan susu, biji kopi, atau cup, lalu susun resepnya.'
          }
          action={
            edit &&
            !stock.length && (
              <Button
                className="h-12"
                onClick={() => setForm({ ingredient: null })}
              >
                <Plus />
                Tambah bahan pertama
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((row) => (
            <li key={row.ingredient.id}>
              <StockCard
                row={row}
                edit={edit}
                onMove={(kind) => setMove({ row, kind })}
                onEdit={() => setForm({ ingredient: row.ingredient })}
                onRemove={() => setRemove(row.ingredient)}
              />
            </li>
          ))}
        </ul>
      )}
      {form && (
        <IngredientForm
          ingredient={form.ingredient}
          others={stock.map((row) => row.ingredient)}
          onClose={() => setForm(null)}
        />
      )}
      {move && (
        <MoveDialog
          row={move.row}
          first={move.kind}
          outlet={outlet}
          exact={readsSales}
          onClose={() => setMove(null)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.name}?`}
          note={
            used
              ? `Bahan ini dipakai di ${used} resep. Biaya resep itu menjadi tidak lengkap.`
              : 'Catatan lamanya tetap tersimpan, tetapi tidak ditampilkan lagi.'
          }
          done="Bahan dihapus."
          onConfirm={() => dbDelete('ingredients', remove.id)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

function StockCard({
  row,
  edit,
  onMove,
  onEdit,
  onRemove,
}: {
  row: IngredientStock;
  edit: boolean;
  onMove: (kind: MoveKind) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { ingredient, left, daily, daysLeft } = row;
  const state = STATE[row.state];
  const buy = packsToBuy(row, COVER);
  // Penuh berarti cukup untuk dua minggu, atau tiga kali batas bila belum ada pemakaian.
  const full = Math.max(daily * 14, ingredient.minStock * 3, 1);
  const share = Math.min(1, Math.max(0, (left ?? 0) / full));
  return (
    <Card className="flex h-full flex-col">
      <div className="flex-1 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-semibold leading-snug">
            {ingredient.name}
          </h3>
          <StatusPill tone={state.tone}>{state.label}</StatusPill>
        </div>
        <p className="mt-2 text-2xl font-bold tabular-nums">
          {left === null ? '–' : amountText(Math.max(0, left), ingredient.unit)}
        </p>
        <div
          aria-hidden="true"
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={`h-full rounded-full ${row.state === 'aman' ? 'bg-emerald-500' : row.state === 'habis' ? 'bg-destructive' : 'bg-amber-500'}`}
            style={{ width: `${share * 100}%` }}
          />
        </div>
        <p className="mt-2.5 text-sm text-muted-foreground">
          {left !== null && left < 0
            ? `Terpakai ${amountText(-left, ingredient.unit)} lebih banyak dari catatan. Hitung ulang bahannya.`
            : daily > 0
              ? `Terpakai ${amountText(daily, ingredient.unit)} per hari${daysLeft !== null ? `, cukup ${daysLeft} hari` : ''}`
              : 'Belum ada pemakaian dari resep'}
        </p>
        {buy > 0 && (
          <p className="mt-1 text-sm font-medium">
            Beli {buy.toLocaleString('id-ID')} {ingredient.packName},{' '}
            {rp(buy * ingredient.packPrice)}
          </p>
        )}
      </div>
      {edit && (
        <div className="flex items-center gap-1 border-t p-1.5">
          <Button
            variant="ghost"
            className="h-11 flex-1 text-primary"
            aria-label={`Catat ${ingredient.name} masuk`}
            onClick={() => onMove('masuk')}
          >
            <Plus />
            Masuk
          </Button>
          <Button
            variant="ghost"
            className="h-11 flex-1"
            aria-label={`Hitung ${ingredient.name}`}
            onClick={() => onMove('hitung')}
          >
            <ClipboardCheck />
            Hitung
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Lainnya untuk ${ingredient.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onMove('buang')}>
                <TriangleAlert />
                Catat terbuang
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil />
                Ubah bahan
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={onRemove}
              >
                <Trash2 />
                Hapus
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </Card>
  );
}
