import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import RangePicker from '@/components/RangePicker';
import { Segmented, type SegmentOption } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { useOutletScope } from '@/data/scope';
import { presets, type Range } from '@/domain/report';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';

export interface View {
  range: Range;
  outletId: string;
  place: string;
  outlets: Outlet[];
}

interface Props<T extends string> {
  label: string;
  tabs: readonly SegmentOption<T>[];
  children: (tab: T, view: View) => ReactNode;
}

/** Pilihan jenis, outlet, dan tanggal di atas setiap halaman laporan. Jenisnya tersimpan di alamat halaman. */
export default function ReportFrame<T extends string>({
  label,
  tabs,
  children,
}: Props<T>) {
  const [params, setParams] = useSearchParams();
  const tab =
    tabs.find((item) => item.value === params.get('tab'))?.value ??
    tabs[0].value;
  const [range, setRange] = useState<Range>(() => presets()[2].range);
  const scope = useOutletScope();
  const [chosen, setChosen] = useState('');
  const outlets = useDbQuery<Outlet>('outlets');
  const outletId = scope ?? chosen;
  const place =
    outlets.find((outlet) => String(outlet.id) === outletId)?.name ??
    'Semua outlet';

  return (
    <div className="space-y-4 pb-10">
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Segmented
          as="tab"
          label={label}
          value={tab}
          options={tabs}
          onChange={(value) => setParams({ tab: value }, { replace: true })}
          fill
          className="sm:w-fit"
        />
        {!scope && outlets.length > 1 && (
          <SelectBox
            label="Outlet"
            value={chosen}
            onChange={setChosen}
            options={optionsOf(outlets, 'Semua outlet')}
            className="sm:w-56"
          />
        )}
      </div>
      <RangePicker value={range} onChange={setRange} />
      {children(tab, { range, outletId, place, outlets })}
    </div>
  );
}
