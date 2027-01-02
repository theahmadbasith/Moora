import { useMemo } from 'react';
import { channelReport } from '@/domain/channel-report';
import { previousRange } from '@/domain/insight';
import { promoReport } from '@/domain/promo-report';
import { taxReport } from '@/domain/tax-report';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import DocReport from './DocReport';
import type { View } from './ReportFrame';
import { useSales } from './use-sales';

/** Periode yang dipilih dan periode sebelumnya, untuk menunjukkan naik turunnya. */
function usePair({ range, outletId }: View) {
  const earlier = useMemo(() => previousRange(range), [range]);
  return {
    earlier,
    now: useSales(range, outletId),
    old: useSales(earlier, outletId),
  };
}

export function TaxReport(view: View) {
  const { range, place, outlets } = view;
  const { earlier, now, old } = usePair(view);
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const name = store?.taxName || 'PPN';
  const names = useMemo(
    () => new Map(outlets.map((row) => [String(row.id), row.name])),
    [outlets],
  );
  const [doc, before] = useMemo(
    () => [
      taxReport({ place, ...range }, now.sales, name, (id) => names.get(id)),
      taxReport({ place, ...earlier }, old.sales, name, (id) => names.get(id)),
    ],
    [place, range, earlier, now.sales, old.sales, name, names],
  );
  const notes = [
    ...(store && !store.enableTax
      ? [
          'Pajak sedang dimatikan di Pengaturan, jadi penjualan baru tidak dipungut pajak.',
        ]
      : []),
    'Pesanan ojek online tidak dipungut pajak oleh Moora dan tampil di Penjualan tanpa pajak.',
  ];
  return (
    <DocReport doc={doc} old={before} loading={now.loading} notes={notes} />
  );
}

export function ChannelReport(view: View) {
  const { range, place } = view;
  const { earlier, now, old } = usePair(view);
  const [doc, before] = useMemo(
    () => [
      channelReport({ place, ...range }, now.sales, now.items),
      channelReport({ place, ...earlier }, old.sales, old.items),
    ],
    [place, range, earlier, now.sales, now.items, old.sales, old.items],
  );
  return (
    <DocReport
      doc={doc}
      old={before}
      loading={now.loading}
      notes={[
        'Uang yang diterima dihitung dari komisi di Harga Ojek Online. Cocokkan dengan mutasi pencairan aplikasinya.',
      ]}
    />
  );
}

export function PromoReport(view: View) {
  const { range, place } = view;
  const { earlier, now, old } = usePair(view);
  const [doc, before] = useMemo(
    () => [
      promoReport({ place, ...range }, now.sales, now.items),
      promoReport({ place, ...earlier }, old.sales, old.items),
    ],
    [place, range, earlier, now.sales, now.items, old.sales, old.items],
  );
  return <DocReport doc={doc} old={before} loading={now.loading} />;
}
