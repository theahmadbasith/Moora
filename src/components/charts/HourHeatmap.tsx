import { useState } from 'react';
import { WEEKDAYS, type BusyHours } from '@/domain/insight';
import { cn } from '@/lib/utils';

const hourText = (hour: number): string =>
  `${String(hour).padStart(2, '0')}.00`;
/** Lima tingkat satu warna. Nol dibedakan dengan warna dasar, bukan warna paling muda. */
const LEVELS = [0.18, 0.36, 0.55, 0.76, 1];

/** Jam ramai per hari. Ketuk satu kotak untuk membaca jumlahnya. */
export default function HourHeatmap({
  busy,
  empty,
  format = (value) => `${value.toLocaleString('id-ID')} transaksi`,
}: {
  busy: BusyHours;
  empty: string;
  /** Tulisan untuk isi satu kotak. Kosong berarti jumlah transaksi. */
  format?: (value: number) => string;
}) {
  const [picked, setPicked] = useState<{ day: number; hour: number } | null>(
    null,
  );
  if (!busy.peak)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  const hours = Array.from(
    { length: busy.to - busy.from + 1 },
    (_, index) => busy.from + index,
  );
  const shown = picked ?? busy.peak;
  const level = (count: number) =>
    LEVELS[
      Math.min(
        LEVELS.length - 1,
        Math.ceil((count / busy.max) * LEVELS.length) - 1,
      )
    ];
  return (
    <div>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {picked ? '' : 'Paling ramai '}
        <b className="font-semibold text-foreground">
          {WEEKDAYS[shown.day]} {hourText(shown.hour)}
        </b>
        , {format(busy.grid[shown.day][shown.hour])}
      </p>
      <div className="scrollbar-hide -mx-1 overflow-x-auto px-1 pb-1">
        <div
          className="grid min-w-full gap-1"
          style={{
            gridTemplateColumns: `2.5rem repeat(${hours.length}, minmax(1.25rem, 1fr))`,
          }}
        >
          {WEEKDAYS.map((name, day) => (
            <div key={name} className="contents">
              <span className="self-center text-xs text-muted-foreground">
                {name.slice(0, 3)}
              </span>
              {hours.map((hour) => {
                const count = busy.grid[day][hour];
                const active = shown.day === day && shown.hour === hour;
                return (
                  <button
                    key={hour}
                    type="button"
                    tabIndex={count ? 0 : -1}
                    aria-label={`${name} ${hourText(hour)}, ${format(count)}`}
                    onClick={() => setPicked({ day, hour })}
                    onPointerEnter={(event) =>
                      event.pointerType === 'mouse' && setPicked({ day, hour })
                    }
                    className={cn(
                      'h-7 rounded-[5px] bg-muted',
                      active &&
                        'outline outline-2 outline-offset-1 outline-foreground',
                    )}
                    style={
                      count
                        ? {
                            background: `color-mix(in srgb, var(--series-1) ${level(count) * 100}%, hsl(var(--card)))`,
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ))}
          <span />
          {hours.map((hour) => (
            <span
              key={hour}
              className="text-center text-[11px] tabular-nums text-muted-foreground"
            >
              {hour % 2 === busy.from % 2 ? hour : ''}
            </span>
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-3 flex items-center justify-end gap-1 text-xs text-muted-foreground"
      >
        Sepi
        <span className="ml-1 size-3 rounded-sm bg-muted" />
        {LEVELS.map((value) => (
          <span
            key={value}
            className="size-3 rounded-sm"
            style={{
              background: `color-mix(in srgb, var(--series-1) ${value * 100}%, hsl(var(--card)))`,
            }}
          />
        ))}
        <span className="ml-1">Ramai</span>
      </div>
    </div>
  );
}
