import * as React from 'react';
import { CalendarDays, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { PopPanel } from '@/components/ui/pop-panel';
import { addDays, orderRange, shortDate } from '@/domain/calendar';
import { jakartaDate } from '@/domain/dates';
import { cn } from '@/lib/utils';

const FIELD = cn(
  'flex h-12 w-full min-w-0 items-center gap-2.5 rounded-xl border border-input bg-card px-3.5 text-left text-sm transition-[border-color,box-shadow]',
  'hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20',
  'aria-expanded:border-primary aria-expanded:ring-[3px] aria-expanded:ring-primary/20',
);

interface DateProps {
  value: string;
  onChange: (iso: string) => void;
  label: string;
  placeholder?: string;
  min?: string;
  max?: string;
  /** Menampilkan tombol untuk mengosongkan tanggal. */
  clearable?: boolean;
  id?: string;
  className?: string;
}

/** Pemilih satu tanggal. Nilainya teks YYYY-MM-DD, kosong bila belum dipilih. */
export function DatePicker({
  value,
  onChange,
  label,
  placeholder = 'Pilih tanggal',
  min,
  max,
  clearable,
  id,
  className,
}: DateProps) {
  const [open, setOpen] = React.useState(false);
  const today = jakartaDate();
  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };
  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max);

  return (
    <div className={cn('relative', className)}>
      <PopPanel
        open={open}
        onOpenChange={setOpen}
        title={label}
        trigger={
          <button
            id={id}
            type="button"
            aria-label={`${label}: ${value ? shortDate(value) : 'belum dipilih'}`}
            className={cn(FIELD, clearable && value && 'pr-11')}
          >
            <CalendarDays
              aria-hidden="true"
              className="size-4 shrink-0 text-primary"
            />
            <span
              className={cn(
                'min-w-0 flex-1 truncate',
                !value && 'text-muted-foreground',
              )}
            >
              {value ? shortDate(value) : placeholder}
            </span>
          </button>
        }
      >
        <Calendar value={value} min={min} max={max} onPick={pick} />
        {(allowed(today) || (clearable && value)) && (
          <div className="mt-1 flex justify-between gap-2 border-t pt-2">
            {clearable && value ? (
              <Button
                type="button"
                variant="ghost"
                className="h-10"
                onClick={() => pick('')}
              >
                Kosongkan
              </Button>
            ) : (
              <span />
            )}
            {allowed(today) && (
              <Button
                type="button"
                variant="ghost"
                className="h-10 text-primary"
                onClick={() => pick(today)}
              >
                Hari ini
              </Button>
            )}
          </div>
        )}
      </PopPanel>
      {clearable && value && (
        <button
          type="button"
          aria-label={`Kosongkan ${label.toLowerCase()}`}
          className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-accent"
          onClick={() => onChange('')}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

interface RangeProps {
  value: { from: string; to: string };
  onChange: (range: { from: string; to: string }) => void;
  label?: string;
  min?: string;
  max?: string;
  className?: string;
}

/** Pemilih rentang: ketuk tanggal awal, lalu tanggal akhir. */
export function DateRangePicker({
  value,
  onChange,
  label = 'Rentang tanggal',
  min,
  max,
  className,
}: RangeProps) {
  const [open, setOpen] = React.useState(false);
  const [first, setFirst] = React.useState<string | null>(null);
  const text =
    value.from === value.to
      ? shortDate(value.from)
      : `${shortDate(value.from)} - ${shortDate(value.to)}`;

  const toggle = (next: boolean) => {
    setFirst(null);
    setOpen(next);
  };
  const pick = (iso: string) => {
    if (!first) {
      setFirst(iso);
      return;
    }
    onChange(orderRange(first, iso));
    toggle(false);
  };
  const quick = (days: number) => {
    const to = max ?? jakartaDate();
    onChange({ from: addDays(to, 1 - days), to });
    toggle(false);
  };

  return (
    <div className={className}>
      <PopPanel
        open={open}
        onOpenChange={toggle}
        title={label}
        align="end"
        trigger={
          <button
            type="button"
            aria-label={`${label}: ${text}`}
            className={FIELD}
          >
            <CalendarDays
              aria-hidden="true"
              className="size-4 shrink-0 text-primary"
            />
            <span className="min-w-0 flex-1 truncate tabular-nums">{text}</span>
          </button>
        }
      >
        <p
          aria-live="polite"
          className="px-2 pb-1 pt-0.5 text-center text-sm text-muted-foreground"
        >
          {first ? (
            <>
              Mulai <b className="text-foreground">{shortDate(first)}</b>, pilih
              tanggal akhir
            </>
          ) : (
            'Pilih tanggal awal'
          )}
        </p>
        <Calendar
          value={first ?? undefined}
          from={first ? undefined : value.from}
          to={first ? undefined : value.to}
          min={min}
          max={max}
          onPick={pick}
        />
        <div className="mt-1 grid grid-cols-3 gap-1.5 border-t pt-2">
          {[14, 60, 90].map((days) => (
            <Button
              key={days}
              type="button"
              variant="ghost"
              className="h-10 px-2"
              onClick={() => quick(days)}
            >
              {days} hari
            </Button>
          ))}
        </div>
      </PopPanel>
    </div>
  );
}
