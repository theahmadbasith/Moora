import { useMemo, useState } from 'react';
import HourHeatmap from '@/components/charts/HourHeatmap';
import ColumnChart from '@/components/charts/ColumnChart';
import TrendChart from '@/components/charts/TrendChart';
import { Segmented } from '@/components/ui/segmented';
import { SelectBox } from '@/components/ui/select-box';
import { SectionCard } from '@/components/ui/surface';
import {
  busyBy,
  hourChart,
  timeNotes,
  timeReport,
  weekdayChart,
  type Measure,
} from '@/domain/time-analysis';
import type { View } from '@/features/reports/ReportFrame';
import ReportView from '@/features/reports/ReportView';
import { useSales } from '@/features/reports/use-sales';
import { rp } from '@/lib/money';

const MEASURES = [
  { value: 'transaksi', label: 'Transaksi' },
  { value: 'penjualan', label: 'Penjualan' },
  { value: 'porsi', label: 'Porsi' },
] as const;
const EMPTY = 'Belum ada penjualan di periode ini.';

/** Kapan paling ramai: semua menu atau satu menu, satu outlet atau semuanya. */
export default function TimeAnalysis({
  range,
  outletId,
  place,
  outlets,
}: View) {
  const { sales, items, loading } = useSales(range, outletId);
  const [measure, setMeasure] = useState<Measure>('transaksi');
  const [picked, setPicked] = useState('');
  const { doc, products } = useMemo(() => {
    const names = new Map(outlets.map((row) => [String(row.id), row.name]));
    return timeReport({ place, ...range }, sales, items, (id) => names.get(id));
  }, [place, range, sales, items, outlets]);
  // Menu yang dipilih bisa hilang dari daftar setelah outlet atau tanggalnya diganti.
  const product = products.some((row) => row.id === picked) ? picked : '';
  const busy = useMemo(
    () => busyBy(sales, items, measure, product),
    [sales, items, measure, product],
  );
  const notes = useMemo(
    () => timeNotes(busyBy(sales, items, 'transaksi'), range, products),
    [sales, items, range, products],
  );
  const hours = hourChart(busy, measure);
  const week = weekdayChart(busy, range, measure);
  const format = (value: number): string =>
    measure === 'penjualan'
      ? rp(value)
      : `${value.toLocaleString('id-ID')} ${measure}`;

  return (
    <ReportView doc={doc} loading={loading} notes={notes}>
      <div className="grid gap-2 sm:flex sm:items-center">
        <Segmented
          label="Yang dihitung"
          value={measure}
          options={MEASURES}
          onChange={setMeasure}
          fill
          className="sm:w-fit"
        />
        <SelectBox
          label="Menu"
          value={product}
          onChange={setPicked}
          options={[
            { value: '', label: 'Semua menu' },
            ...products.map((row) => ({ value: row.id, label: row.name })),
          ]}
          className="sm:w-64"
        />
      </div>
      <SectionCard title="Jam dan hari">
        <HourHeatmap
          // Kotak yang sedang dipilih milik ukuran dan menu sebelumnya.
          key={`${measure}${product}`}
          busy={busy}
          empty={EMPTY}
          format={format}
        />
      </SectionCard>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard title={hours.title}>
          <TrendChart chart={hours} empty={EMPTY} />
        </SectionCard>
        <SectionCard title={week.title}>
          <ColumnChart chart={week} empty={EMPTY} format={format} />
        </SectionCard>
      </div>
    </ReportView>
  );
}
