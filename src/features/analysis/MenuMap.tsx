import { useMemo, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Eye,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react';
import MixChart from '@/components/charts/MixChart';
import RankList from '@/components/charts/RankList';
import { Card, SectionCard } from '@/components/ui/surface';
import { useStock } from '@/data/stock';
import { MIX_GROUPS, menuReport, type MixGroup } from '@/domain/menu-report';
import type { ReportTable } from '@/domain/report';
import { rp } from '@/lib/money';
import ReportView from '@/features/reports/ReportView';
import type { View } from '@/features/reports/ReportFrame';
import { useSales } from '@/features/reports/use-sales';

const ICONS: Record<MixGroup, LucideIcon> = {
  bintang: Star,
  laris: ArrowUpRight,
  peluang: Sparkles,
  tinjau: Eye,
};
const NAMES = 3;

/** Menu mana yang layak didorong, dinaikkan harganya, atau dihentikan. */
export default function MenuMap({
  range,
  outletId,
  place,
  extra,
  children,
}: View & {
  /** Tabel tambahan untuk cetakan dan Excel. */ extra: ReportTable[];
  children: ReactNode;
}) {
  const { sales, items, loading } = useSales(range, outletId);
  const { products } = useStock(outletId || undefined);
  const { doc, mix } = useMemo(
    () => menuReport({ place, ...range }, sales, items, products),
    [place, range, sales, items, products],
  );
  const best = mix.rows
    .filter((row) => row.profit > 0)
    .map((row) => ({
      key: row.id,
      label: row.name,
      value: row.profit,
      count: row.quantity,
    }));

  return (
    <ReportView
      doc={{ ...doc, tables: [...doc.tables, ...extra] }}
      loading={loading}
      charted={extra.map((table) => table.title)}
    >
      <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard title="Peta menu">
          <MixChart mix={mix} />
        </SectionCard>
        <SectionCard title="Penyumbang untung terbesar">
          <RankList
            rows={best}
            format={(row) => rp(row.value)}
            detail={(row) => `${row.count.toLocaleString('id-ID')} terjual`}
            empty="Belum ada menu terjual."
          />
        </SectionCard>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {MIX_GROUPS.map(({ id, label, meaning, advice }) => {
          const Icon = ICONS[id];
          const rows = mix.rows.filter((row) => row.group === id);
          return (
            <li key={id}>
              <Card className="h-full flex flex-col p-4">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold leading-tight">{label}</h3>
                    <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                      {meaning}
                    </p>
                  </div>
                  <b className="text-2xl tabular-nums">{rows.length}</b>
                </div>
                <p className="mt-3 text-sm leading-relaxed">{advice}</p>
                {rows.length > 0 && (
                  <p className="mt-auto pt-3 text-sm font-medium">
                    {rows
                      .slice(0, NAMES)
                      .map((row) => row.name)
                      .join(', ')}
                    {rows.length > NAMES &&
                      ` dan ${rows.length - NAMES} lainnya`}
                  </p>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      {children}
    </ReportView>
  );
}
