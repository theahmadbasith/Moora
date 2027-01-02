import TrendChart from '@/components/charts/TrendChart';
import { SectionCard } from '@/components/ui/surface';
import type { ReportDoc } from '@/domain/report';
import ReportView from './ReportView';

/** Laporan yang seluruh isinya sudah ada di dokumennya: angka utama, grafik waktu, lalu tabel. */
export default function DocReport({
  doc,
  old,
  loading,
  notes,
}: {
  doc: ReportDoc;
  old?: ReportDoc;
  loading: boolean;
  notes?: string[];
}) {
  return (
    <ReportView doc={doc} old={old} loading={loading} notes={notes}>
      {doc.charts?.map((chart) => (
        <SectionCard key={chart.title} title={chart.title}>
          <TrendChart chart={chart} loading={loading} />
        </SectionCard>
      ))}
    </ReportView>
  );
}
