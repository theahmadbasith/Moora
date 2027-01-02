import { useMemo } from 'react';
import { Clock, Star } from 'lucide-react';
import Delta from '@/components/charts/Delta';
import RankList from '@/components/charts/RankList';
import { Card, SectionCard } from '@/components/ui/surface';
import { outletReport, outletRows, type OutletRow } from '@/domain/compare';
import { previousRange } from '@/domain/insight';
import type { View } from '@/features/reports/ReportFrame';
import ReportView from '@/features/reports/ReportView';
import { useSales } from '@/features/reports/use-sales';
import { rp } from '@/lib/money';

/** Semua outlet berdampingan. Pilihan outlet di atas mempersempitnya menjadi satu. */
export default function OutletAnalysis({
  range,
  outletId,
  place,
  outlets,
}: View) {
  const now = useSales(range, outletId);
  const earlier = useMemo(() => previousRange(range), [range]);
  const old = useSales(earlier, outletId);
  const rows = useMemo(
    () =>
      outletRows(
        outlets.filter(
          (outlet) =>
            outlet.isActive !== false &&
            (!outletId || String(outlet.id) === outletId),
        ),
        now.sales,
        old.sales,
        now.items,
      ),
    [outlets, outletId, now.sales, now.items, old.sales],
  );
  const doc = useMemo(
    () => outletReport({ place, ...range }, rows),
    [place, range, rows],
  );
  const ranks = (value: (row: OutletRow) => number) =>
    rows
      .filter((row) => value(row) > 0)
      .map((row) => ({
        key: row.id,
        label: row.name,
        value: value(row),
        count: row.orders,
      }))
      .sort((a, b) => b.value - a.value);

  return (
    <ReportView doc={doc} loading={now.loading} charted={['Ciri tiap outlet']}>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <li key={row.id}>
            <Card className="h-full p-4">
              <h3 className="truncate font-semibold">{row.name}</h3>
              <p className="mt-2 text-2xl font-bold leading-none tabular-nums">
                {rp(row.sales)}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                <Delta now={row.sales} before={row.before} />
              </p>
              <dl className="mt-4 space-y-2 border-t pt-3 text-sm">
                <div className="flex items-center gap-2">
                  <Clock
                    aria-hidden="true"
                    className="size-4 shrink-0 text-primary"
                  />
                  <dt className="text-muted-foreground">Jam teramai</dt>
                  <dd className="ml-auto text-right font-medium">{row.peak}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Star
                    aria-hidden="true"
                    className="size-4 shrink-0 text-primary"
                  />
                  <dt className="shrink-0 text-muted-foreground">Terlaris</dt>
                  <dd className="ml-auto truncate text-right font-medium">
                    {row.best}
                  </dd>
                </div>
              </dl>
            </Card>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <SectionCard title="Rata-rata per transaksi">
          <RankList
            rows={ranks((row) => row.average)}
            format={(row) => rp(row.value)}
            detail={(row) => `${row.count.toLocaleString('id-ID')} transaksi`}
            empty="Belum ada penjualan."
          />
        </SectionCard>
        <SectionCard title="Margin laba">
          <RankList
            rows={ranks((row) => row.margin)}
            format={(row) => `${row.value.toLocaleString('id-ID')}%`}
            detail={(row) =>
              `Laba ${rp(rows.find((entry) => entry.id === row.key)?.profit ?? 0)}`
            }
            empty="Belum ada laba."
          />
        </SectionCard>
      </div>
    </ReportView>
  );
}
