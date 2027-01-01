import { useMemo } from 'react';
import { DateRangePicker } from '@/components/ui/date-picker';
import { Segmented } from '@/components/ui/segmented';
import { jakartaDate } from '@/domain/dates';
import { presets, type Range } from '@/domain/report';

/** Periode laporan: pilihan cepat dan rentang bebas lewat kalender. */
export default function RangePicker({
  value,
  onChange,
}: {
  value: Range;
  onChange: (range: Range) => void;
}) {
  const choices = useMemo(() => presets(), []);
  const active =
    choices.find(
      (choice) =>
        choice.range.from === value.from && choice.range.to === value.to,
    )?.label ?? '';
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Segmented
        label="Periode"
        value={active}
        options={choices.map((choice) => ({
          value: choice.label,
          label: choice.label,
        }))}
        onChange={(label) =>
          onChange(choices.find((choice) => choice.label === label)!.range)
        }
      />
      <DateRangePicker
        value={value}
        onChange={onChange}
        max={jakartaDate()}
        className="sm:w-64"
      />
    </div>
  );
}
