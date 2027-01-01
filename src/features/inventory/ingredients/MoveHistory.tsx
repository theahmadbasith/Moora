import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ClipboardCheck,
  History,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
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
  countGaps,
  unitCost,
  type Ingredient,
  type IngredientMove,
  type MoveKind,
} from '@/domain/ingredient';
import { dbDelete } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const KIND: Record<
  MoveKind,
  { label: string; icon: LucideIcon; tone: string; sign: string }
> = {
  masuk: {
    label: 'Masuk',
    icon: ArrowDownToLine,
    tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    sign: '+',
  },
  buang: {
    label: 'Terbuang',
    icon: TriangleAlert,
    tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    sign: '-',
  },
  hitung: {
    label: 'Hitungan',
    icon: ClipboardCheck,
    tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
    sign: '',
  },
};
const PAGE = 30;
const MONTH = 30 * 86_400_000;

/** Catatan bahan di satu outlet, beserta bahan yang hilang tanpa penjualan. */
export default function MoveHistory({
  moves,
  ingredients,
  edit,
}: {
  moves: IngredientMove[];
  ingredients: Ingredient[];
  edit: boolean;
}) {
  const [kind, setKind] = useState<'semua' | MoveKind>('semua');
  const [limit, setLimit] = useState(PAGE);
  const [remove, setRemove] = useState<IngredientMove | null>(null);
  const known = useMemo(
    () => new Map(ingredients.map((entry) => [entry.id, entry])),
    [ingredients],
  );
  const gaps = useMemo(
    () => countGaps(moves, ingredients),
    [moves, ingredients],
  );
  const rows = moves
    .filter(
      (move) =>
        known.has(move.ingredientId) &&
        (kind === 'semua' || move.kind === kind),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const month = Date.now() - MONTH;
  const recent = moves.filter(
    (move) => known.has(move.ingredientId) && Date.parse(move.date) >= month,
  );
  const spent = recent
    .filter((move) => move.kind === 'masuk')
    .reduce((total, move) => total + (Number(move.cost) || 0), 0);
  const wasted = recent
    .filter((move) => move.kind === 'buang')
    .reduce(
      (total, move) =>
        total + unitCost(known.get(move.ingredientId)!) * move.quantity,
      0,
    );
  const lost = gaps
    .filter((entry) => entry.gap < 0 && Date.parse(entry.move.date) >= month)
    .reduce((total, entry) => total - entry.value, 0);

  if (!moves.length)
    return (
      <EmptyState
        icon={History}
        title="Belum ada catatan bahan"
        note="Bahan masuk, hitungan, dan yang terbuang muncul di sini."
      />
    );
  return (
    <div className="space-y-4">
      <StatGrid>
        <StatCard
          icon={ArrowDownToLine}
          tone="hijau"
          label="Pembelian"
          value={rp(spent)}
          note="30 hari terakhir"
        />
        <StatCard
          icon={TriangleAlert}
          tone="kuning"
          label="Terbuang"
          value={rp(wasted)}
          note="30 hari terakhir"
        />
        <StatCard
          icon={ClipboardCheck}
          tone="merah"
          label="Kurang saat dihitung"
          value={rp(lost)}
          note="Keluar tanpa penjualan"
        />
      </StatGrid>
      <Segmented
        label="Jenis catatan"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setLimit(PAGE);
        }}
        options={[
          { value: 'semua', label: 'Semua' },
          { value: 'masuk', label: 'Masuk' },
          { value: 'hitung', label: 'Hitungan' },
          { value: 'buang', label: 'Terbuang' },
        ]}
      />
      {!rows.length ? (
        <EmptyState
          icon={History}
          title="Tidak ada catatan jenis ini"
          note="Pilih jenis lain untuk melihat catatannya."
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {rows.slice(0, limit).map((move) => (
              <MoveRow
                key={move.id}
                move={move}
                ingredient={known.get(move.ingredientId)!}
                gap={gaps.find((entry) => entry.move.id === move.id)}
                onRemove={edit ? () => setRemove(move) : undefined}
              />
            ))}
          </ul>
        </Card>
      )}
      {rows.length > limit && (
        <Button
          variant="outline"
          className="h-12 w-full"
          onClick={() => setLimit(limit + PAGE)}
        >
          Tampilkan lagi
        </Button>
      )}
      {remove && (
        <ConfirmDialog
          title="Hapus catatan ini?"
          note="Sisa bahan dihitung ulang tanpa catatan ini."
          done="Catatan dihapus."
          onConfirm={() => dbDelete('ingredientMoves', remove.id)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

function MoveRow({
  move,
  ingredient,
  gap,
  onRemove,
}: {
  move: IngredientMove;
  ingredient: Ingredient;
  gap?: ReturnType<typeof countGaps>[number];
  onRemove?: () => void;
}) {
  const kind = KIND[move.kind];
  const Icon = kind.icon;
  const gapTone: Tone = gap?.unusual
    ? gap.gap < 0
      ? 'merah'
      : 'kuning'
    : 'hijau';
  return (
    <li className="flex items-center gap-3 p-3.5 sm:px-4">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-xl',
          kind.tone,
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{ingredient.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {[
            kind.label,
            new Date(move.date).toLocaleString('id-ID', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            }),
            move.by,
            move.note,
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <b className="block tabular-nums">
          {kind.sign}
          {amountText(move.quantity, ingredient.unit)}
        </b>
        {gap && (
          <StatusPill tone={gapTone} className="mt-1">
            {gap.gap === 0
              ? 'Sesuai'
              : `${gap.gap > 0 ? 'Lebih' : 'Kurang'} ${amountText(Math.abs(gap.gap), ingredient.unit)}`}
          </StatusPill>
        )}
        {move.kind === 'masuk' && !!move.cost && (
          <span className="text-sm tabular-nums text-muted-foreground">
            {rp(move.cost)}
          </span>
        )}
      </div>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label={`Hapus catatan ${ingredient.name}`}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      )}
    </li>
  );
}
