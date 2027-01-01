import { useMemo } from 'react';
import { jakartaDate } from '@/domain/dates';
import { presets, type Range } from '@/domain/report';
import { cn } from '@/lib/utils';

export const segment = (on: boolean) => cn('h-10 whitespace-nowrap rounded-lg px-4 text-sm font-medium', on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted');

export default function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const choices = useMemo(() => presets(), []);
  const today = jakartaDate();
  const same = (r: Range) => r.from === value.from && r.to === value.to;
  const field = (side: keyof Range, label: string) => (
    <input type="date" aria-label={label} max={today} value={value[side]} className="h-12 min-w-0 flex-1 rounded-xl border bg-card px-3 sm:flex-none"
      onChange={e => {
        const day = e.target.value;
        const next = { ...value, [side]: day };
        // Tanggal yang terbalik digeser menjadi satu hari, bukan ditolak.
        if (day) onChange(next.from > next.to ? { from: day, to: day } : next);
      }} />
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Periode" className="flex max-w-full overflow-x-auto rounded-xl border bg-card p-1">{choices.map(c => <button key={c.label} type="button" aria-pressed={same(c.range)} onClick={() => onChange(c.range)} className={segment(same(c.range))}>{c.label}</button>)}</div>
      <div className="flex w-full items-center gap-2 text-sm sm:w-auto">{field('from', 'Dari tanggal')}sampai{field('to', 'Sampai tanggal')}</div>
    </div>
  );
}
