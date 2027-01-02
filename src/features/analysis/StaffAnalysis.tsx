import { useMemo } from 'react';
import RankList from '@/components/charts/RankList';
import { SectionCard } from '@/components/ui/surface';
import { useShifts, type Shift } from '@/features/sales/shift/use-shift';
import { staffReport, type StaffRow } from '@/domain/staff-report';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import ReportView from '@/features/reports/ReportView';
import type { View } from '@/features/reports/ReportFrame';
import { useSales } from '@/features/reports/use-sales';

const NO_SHIFTS: Shift[] = [];

/** Uang laci hanya dibaca oleh akun yang memang boleh melihat shift. */
export default function StaffAnalysis(view: View) {
  const { canView } = usePermissions();
  return canView('shifts') ? (
    <WithShifts {...view} />
  ) : (
    <Board {...view} shifts={NO_SHIFTS} />
  );
}

function WithShifts(view: View) {
  const { shifts } = useShifts(view.outletId || null);
  return <Board {...view} shifts={shifts} />;
}

function Board({ range, outletId, place, shifts }: View & { shifts: Shift[] }) {
  const { sales, items, loading } = useSales(range, outletId);
  const { doc, rows } = useMemo(
    () => staffReport({ place, ...range }, sales, items, shifts),
    [place, range, sales, items, shifts],
  );
  const ranks = (value: (row: StaffRow) => number) =>
    rows
      .filter((row) => row.orders)
      .map((row) => ({
        key: row.name,
        label: row.name,
        value: value(row),
        count: row.orders,
      }))
      .sort((a, b) => b.value - a.value);

  return (
    <ReportView doc={doc} loading={loading}>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <SectionCard title="Penjualan">
          <RankList
            rows={ranks((row) => row.sales)}
            format={(row) => rp(row.value)}
            detail={(row) => `${row.count.toLocaleString('id-ID')} transaksi`}
            empty="Belum ada penjualan."
          />
        </SectionCard>
        <SectionCard title="Rata-rata per transaksi">
          <RankList
            rows={ranks((row) => row.average)}
            format={(row) => rp(row.value)}
            detail={(row) =>
              `${rows.find((entry) => entry.name === row.key)?.perOrder.toLocaleString('id-ID')} porsi per pesanan`
            }
            empty="Belum ada penjualan."
          />
        </SectionCard>
      </div>
    </ReportView>
  );
}
