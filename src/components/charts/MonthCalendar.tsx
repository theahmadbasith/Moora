import { useState } from 'react';
import { longDate, WEEKDAYS } from '@/domain/calendar';
import { heat, monthGrid, type DayTotal } from '@/domain/target';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const LEVELS = ['', '22%', '45%', '70%', '100%'];
const shade = (level: number): React.CSSProperties | undefined =>
  level
    ? {
        background: `color-mix(in srgb, var(--series-1) ${LEVELS[level]}, hsl(var(--card)))`,
      }
    : undefined;

/** Kalender penjualan sebulan. Makin pekat makin ramai; ketuk satu hari untuk membaca angkanya. */
export default function MonthCalendar({
  days,
  today,
  perDay,
}: {
  days: DayTotal[];
  today: string;
  /** Bila diisi, hari yang mencapai angka ini ditandai titik. */
  perDay?: number;
}) {
  const [picked, setPicked] = useState(today);
  const shown = days.find((day) => day.date === picked) ?? days[0];
  const max = Math.max(...days.map((day) => day.total));
  if (!shown) return null;
  return (
    <div>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {longDate(shown.date)}
        <b className="mt-0.5 block text-lg tabular-nums text-foreground">
          {rp(shown.total)}
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {shown.count.toLocaleString('id-ID')} transaksi
          </span>
        </b>
      </p>
      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((name) => (
          <span
            key={name}
            aria-hidden="true"
            className="pb-0.5 text-center text-xs text-muted-foreground"
          >
            {name}
          </span>
        ))}
        {monthGrid(days).map((day, index) => {
          if (!day) return <span key={`kosong-${index}`} />;
          const level = heat(day.total, max);
          const future = day.date > today;
          return (
            <button
              key={day.date}
              type="button"
              disabled={future}
              aria-label={`${longDate(day.date)}, ${rp(day.total)}`}
              aria-pressed={day.date === shown.date}
              onClick={() => setPicked(day.date)}
              style={shade(level)}
              className={cn(
                'relative grid h-11 place-items-center rounded-lg text-sm tabular-nums',
                !level && 'bg-muted',
                future && 'bg-transparent text-muted-foreground/60',
                level === 4 && 'font-semibold text-white',
                day.date === shown.date &&
                  'outline outline-2 outline-offset-1 outline-foreground',
              )}
            >
              {Number(day.date.slice(8))}
              {!!perDay && day.total >= perDay && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 size-1 rounded-full bg-current"
                />
              )}
            </button>
          );
        })}
      </div>
      {!!perDay && (
        <p className="mt-3 flex items-center gap-2 text-[13px] text-muted-foreground">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-foreground"
          />
          Mencapai {rp(perDay)} sehari
        </p>
      )}
    </div>
  );
}
