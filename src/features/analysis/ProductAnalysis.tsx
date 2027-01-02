import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Plus } from 'lucide-react';
import { SectionCard } from '@/components/ui/surface';
import {
  boughtTogether,
  comparisonTables,
  productMoves,
  type ProductMove,
} from '@/domain/compare';
import { previousRange } from '@/domain/insight';
import type { View } from '@/features/reports/ReportFrame';
import { useSales } from '@/features/reports/use-sales';
import { cn } from '@/lib/utils';
import MenuMap from './MenuMap';

const SHOWN = 5;

/** Menu yang didorong, yang turun, dan yang cocok dijadikan paket. */
export default function ProductAnalysis(view: View) {
  const { range, outletId } = view;
  const now = useSales(range, outletId);
  const earlier = useMemo(() => previousRange(range), [range]);
  const old = useSales(earlier, outletId);
  const moves = useMemo(
    () => productMoves(now.sales, now.items, old.sales, old.items),
    [now.sales, now.items, old.sales, old.items],
  );
  const pairs = useMemo(
    () => boughtTogether(now.sales, now.items),
    [now.sales, now.items],
  );
  const extra = useMemo(() => comparisonTables(moves, pairs), [moves, pairs]);
  const compared = old.sales.some((sale) => sale.status === 'lunas');

  return (
    <MenuMap {...view} extra={extra}>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <SectionCard title="Naik" note="Porsi dibanding periode sebelumnya">
          <Moves
            rows={moves.filter((row) => row.gap > 0)}
            empty={
              compared
                ? 'Tidak ada menu yang naik.'
                : 'Periode sebelumnya belum ada penjualan.'
            }
          />
        </SectionCard>
        <SectionCard title="Turun" note="Porsi dibanding periode sebelumnya">
          <Moves
            rows={moves.filter((row) => row.gap < 0)}
            empty="Tidak ada menu yang turun."
          />
        </SectionCard>
        <SectionCard
          title="Sering dibeli bersama"
          note="Cocok dijadikan paket atau ditawarkan kasir"
        >
          {pairs.length ? (
            <ul className="divide-y text-sm">
              {pairs.slice(0, SHOWN).map((pair) => (
                <li
                  key={pair.key}
                  className="flex min-h-12 items-center gap-3 py-2"
                >
                  <span className="min-w-0 flex-1 leading-snug">
                    {pair.names[0]}
                    <Plus
                      aria-label="dan"
                      className="mx-1 inline size-3.5 text-muted-foreground"
                    />
                    {pair.names[1]}
                  </span>
                  <span className="shrink-0 text-right">
                    <b className="block font-semibold tabular-nums">
                      {pair.count} pesanan
                    </b>
                    <span className="text-xs text-muted-foreground">
                      {pair.percent}% ikut dibeli
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Belum ada dua menu yang berulang kali dipesan bersama.
            </p>
          )}
        </SectionCard>
      </div>
    </MenuMap>
  );
}

function Moves({ rows, empty }: { rows: ProductMove[]; empty: string }) {
  if (!rows.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  return (
    <ul className="divide-y text-sm">
      {rows.slice(0, SHOWN).map((row) => {
        const Icon = row.gap > 0 ? ArrowUpRight : ArrowDownRight;
        return (
          <li key={row.id} className="flex min-h-12 items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{row.name}</span>
              <span className="text-xs text-muted-foreground">
                {row.before.toLocaleString('id-ID')} menjadi{' '}
                {row.now.toLocaleString('id-ID')} porsi
              </span>
            </span>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-0.5 font-semibold tabular-nums',
                row.gap > 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-700 dark:text-rose-300',
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              {row.percent === null
                ? 'Baru'
                : `${Math.abs(row.percent).toLocaleString('id-ID')}%`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
