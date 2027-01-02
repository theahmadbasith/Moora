import { useMemo, useState } from 'react';
import {
  CircleCheck,
  Hourglass,
  PackageX,
  Snowflake,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { SectionCard } from '@/components/ui/surface';
import { useStock } from '@/data/stock';
import { jakartaDate } from '@/domain/dates';
import {
  PACES,
  turnoverReport,
  turnoverRows,
  type Pace,
  type TurnoverRow,
} from '@/domain/turnover';
import type { View } from '@/features/reports/ReportFrame';
import ReportView from '@/features/reports/ReportView';
import { useSales } from '@/features/reports/use-sales';
import { useDbQuery } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

type Move = Parameters<typeof turnoverRows>[4][number] & {
  outletId?: string | number;
};
const ICONS: Record<Pace, LucideIcon> = {
  cepat: Zap,
  normal: CircleCheck,
  lambat: Hourglass,
  diam: Snowflake,
  habis: PackageX,
};
const SHOWN = 12;
const cover = (row: TurnoverRow): string => {
  if (row.stock <= 0) return 'Habis';
  if (row.daysLeft === null) return 'Belum terjual';
  return row.daysLeft < 1
    ? 'Habis hari ini'
    : `Cukup ${Math.floor(row.daysLeft).toLocaleString('id-ID')} hari`;
};

/** Barang mana yang cepat berputar, dan modal mana yang diam di rak. */
export default function TurnoverAnalysis({ range, outletId, place }: View) {
  // Stok akhir periode dihitung mundur dari sisa sekarang, jadi penjualan sampai hari ini ikut dibaca.
  const until = useMemo(
    () => ({
      from: range.from,
      to: range.to > jakartaDate() ? range.to : jakartaDate(),
    }),
    [range],
  );
  const { sales, items, loading } = useSales(until, outletId);
  const { products } = useStock(outletId || undefined);
  const ins = useDbQuery<Move>('stockIns');
  const outs = useDbQuery<Move>('stockOuts');
  const [pace, setPace] = useState<Pace>('diam');
  const rows = useMemo(() => {
    const here = (row: Move) =>
      !outletId || String(row.outletId ?? '') === outletId;
    return turnoverRows(
      range,
      products,
      sales,
      items,
      ins.filter(here),
      outs.filter(here),
    );
  }, [range, products, sales, items, ins, outs, outletId]);
  const doc = useMemo(
    () => turnoverReport({ place, ...range }, rows),
    [place, range, rows],
  );
  const groups = PACES.map((entry) => ({
    ...entry,
    rows: rows.filter((row) => row.pace === entry.id),
  }));
  // Kelompok pilihan yang kosong diganti kelompok pertama yang berisi.
  const shown =
    groups.find((group) => group.id === pace && group.rows.length) ??
    groups.find((group) => group.rows.length) ??
    groups[0];

  return (
    <ReportView doc={doc} loading={loading}>
      <div
        role="group"
        aria-label="Kecepatan barang"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
      >
        {groups.map((group) => {
          const Icon = ICONS[group.id];
          const active = group.id === shown.id;
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={active}
              disabled={!group.rows.length}
              onClick={() => setPace(group.id)}
              className={cn(
                'flex min-h-24 flex-col rounded-2xl border bg-card p-3.5 text-left shadow-card transition-colors',
                'hover:bg-accent disabled:opacity-60 disabled:hover:bg-card',
                active && 'border-primary bg-primary/5 hover:bg-primary/5',
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon
                  aria-hidden="true"
                  className={cn(
                    'size-4 shrink-0',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
                {group.label}
              </span>
              <b className="mt-auto pt-2 text-2xl leading-none tabular-nums">
                {group.rows.length}
              </b>
              <span className="mt-1.5 text-xs tabular-nums text-muted-foreground">
                {rp(group.rows.reduce((total, row) => total + row.value, 0))}
              </span>
            </button>
          );
        })}
      </div>
      <SectionCard
        title={shown.label}
        note={`${shown.meaning}. ${shown.advice}`}
      >
        {shown.rows.length ? (
          <ul className="divide-y">
            {shown.rows.slice(0, SHOWN).map((row) => (
              <li
                key={row.id}
                className="flex min-h-14 items-center gap-3 py-2.5 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{row.name}</span>
                  <span className="text-xs text-muted-foreground">
                    Sisa {row.stock.toLocaleString('id-ID')} {row.unit}, terjual{' '}
                    {row.sold.toLocaleString('id-ID')}
                    {row.turns !== null &&
                      row.sold > 0 &&
                      `, berputar ${row.turns.toLocaleString('id-ID')} kali`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block font-semibold">{cover(row)}</b>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {rp(row.value)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Belum ada barang yang stoknya dihitung.
          </p>
        )}
        {shown.rows.length > SHOWN && (
          <p className="border-t pt-3 text-sm text-muted-foreground">
            {shown.rows.length - SHOWN} barang lain ada di tabel di bawah.
          </p>
        )}
      </SectionCard>
    </ReportView>
  );
}
