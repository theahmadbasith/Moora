import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDays,
  addMonths,
  isoOf,
  longDate,
  MONTHS,
  MONTHS_SHORT,
  monthGrid,
  WEEKDAYS,
} from '@/domain/calendar';
import { jakartaDate } from '@/domain/dates';
import { cn } from '@/lib/utils';

interface Props {
  /** Bulan yang pertama ditampilkan mengikuti tanggal ini. */
  value?: string;
  from?: string;
  to?: string;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
}

const KEYS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
const YEARS_SHOWN = 12;

/** Kalender bulanan dengan pilihan bulan dan tahun. Bisa dijalankan penuh dari papan ketik. */
export function Calendar({ value, from, to, min, max, onPick }: Props) {
  const today = jakartaDate();
  const start = value || to || (max && max < today ? max : today);
  const [cursor, setCursor] = React.useState(start);
  const [view, setView] = React.useState<'hari' | 'bulan' | 'tahun'>('hari');
  const grid = React.useRef<HTMLDivElement>(null);
  const moveFocus = React.useRef(false);
  const year = Number(cursor.slice(0, 4));
  const month = Number(cursor.slice(5, 7)) - 1;
  const firstYear = year - (year % YEARS_SHOWN);
  const blocked = (iso: string) => (!!min && iso < min) || (!!max && iso > max);

  React.useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = KEYS[event.key];
    const page = { PageUp: -1, PageDown: 1 }[event.key];
    if (!step && !page) return;
    event.preventDefault();
    const next = step ? addDays(cursor, step) : addMonths(cursor, page!);
    if (blocked(next)) return;
    moveFocus.current = true;
    setCursor(next);
  };

  const shift = (direction: number) =>
    setCursor((current) =>
      addMonths(
        current,
        direction *
          (view === 'hari' ? 1 : view === 'bulan' ? 12 : 12 * YEARS_SHOWN),
      ),
    );
  const title =
    view === 'hari'
      ? `${MONTHS[month]} ${year}`
      : view === 'bulan'
        ? String(year)
        : `${firstYear} - ${firstYear + YEARS_SHOWN - 1}`;
  const arrow =
    'grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground';
  const tile = (active: boolean) =>
    cn(
      'h-12 rounded-lg text-sm font-medium transition-colors',
      active
        ? 'bg-primary text-primary-foreground'
        : 'hover:bg-accent disabled:opacity-35',
    );

  return (
    <div className="mx-auto w-full max-w-[21rem] select-none p-1 sm:w-[19.5rem]">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Sebelumnya"
          className={arrow}
          onClick={() => shift(-1)}
        >
          <ChevronLeft className="size-5" />
        </button>
        <button
          type="button"
          aria-live="polite"
          className="h-10 rounded-lg px-4 text-[15px] font-semibold transition-colors hover:bg-accent"
          onClick={() =>
            setView((current) =>
              current === 'hari'
                ? 'bulan'
                : current === 'bulan'
                  ? 'tahun'
                  : 'hari',
            )
          }
        >
          {title}
        </button>
        <button
          type="button"
          aria-label="Berikutnya"
          className={arrow}
          onClick={() => shift(1)}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {view === 'hari' && (
        <>
          <div
            aria-hidden="true"
            className="mb-1 grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground"
          >
            {WEEKDAYS.map((name) => (
              <span key={name} className="py-1.5">
                {name}
              </span>
            ))}
          </div>
          <div
            ref={grid}
            role="grid"
            aria-label={title}
            className="grid grid-cols-7 gap-y-0.5"
            onKeyDown={onKeyDown}
          >
            {monthGrid(year, month).map(({ iso, day, outside }) => {
              const edge = iso === value || iso === from || iso === to;
              const inside = !!from && !!to && iso > from && iso < to;
              return (
                <button
                  key={iso}
                  type="button"
                  data-day={iso}
                  aria-label={longDate(iso)}
                  aria-pressed={edge}
                  aria-current={iso === today ? 'date' : undefined}
                  disabled={blocked(iso)}
                  tabIndex={iso === cursor ? 0 : -1}
                  onClick={() => {
                    setCursor(iso);
                    onPick(iso);
                  }}
                  className={cn(
                    'relative h-11 text-sm tabular-nums transition-colors disabled:pointer-events-none disabled:opacity-30',
                    inside
                      ? 'bg-primary/10 text-primary'
                      : 'rounded-lg hover:bg-accent',
                    outside && !edge && 'text-muted-foreground/60',
                    edge &&
                      'z-[1] rounded-lg bg-primary font-bold text-primary-foreground hover:bg-primary',
                    iso === today &&
                      !edge &&
                      'font-bold text-primary after:absolute after:bottom-1.5 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary',
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </>
      )}

      {view === 'bulan' && (
        <div className="grid grid-cols-3 gap-2 py-2">
          {MONTHS_SHORT.map((name, index) => (
            <button
              key={name}
              type="button"
              className={tile(index === month)}
              disabled={
                (!!max && isoOf(year, index, 1) > max) ||
                (!!min && isoOf(year, index, 31) < min)
              }
              onClick={() => {
                setCursor(addMonths(cursor, index - month));
                setView('hari');
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {view === 'tahun' && (
        <div className="grid grid-cols-3 gap-2 py-2">
          {Array.from(
            { length: YEARS_SHOWN },
            (_, index) => firstYear + index,
          ).map((item) => (
            <button
              key={item}
              type="button"
              className={tile(item === year)}
              disabled={
                (!!max && `${item}-01-01` > max) ||
                (!!min && `${item}-12-31` < min)
              }
              onClick={() => {
                setCursor(addMonths(cursor, (item - year) * 12));
                setView('bulan');
              }}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
