import { useState } from 'react';
import { parts } from '@/domain/insight';
import type { Rank } from '@/domain/sales';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { shortNumber } from './TrendChart';

const SIZE = 168;
const WIDTH = 24;
const RADIUS = (SIZE - WIDTH) / 2;
const ROUND = 2 * Math.PI * RADIUS;
/** Celah antarbagian supaya batasnya terlihat tanpa bergantung pada warna. */
const GAP = 3;
const paint = (color: number | null): string =>
  color === null
    ? 'hsl(var(--muted-foreground) / 0.5)'
    : `var(--series-${color + 1})`;

/** Porsi dari keseluruhan sebagai lingkaran, dengan jumlahnya di tengah dan nilai lengkapnya di daftar. */
export default function DonutChart({
  rows,
  label,
  empty,
}: {
  rows: Rank[];
  label: string;
  empty: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const list = parts(rows);
  if (!list.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  const total = list.reduce((sum, part) => sum + part.value, 0);
  const shown = list.find((part) => part.label === picked);
  let start = 0;
  return (
    <div className="grid items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="relative mx-auto" style={{ width: SIZE, height: SIZE }}>
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`${label}: ${list.map((part) => `${part.label} ${part.percent}%`).join(', ')}`}
          className="size-full -rotate-90"
        >
          {list.map((part) => {
            const size = (part.value / total) * ROUND;
            const dash = Math.max(1, size - (list.length > 1 ? GAP : 0));
            const offset = -start;
            start += size;
            return (
              <circle
                key={part.label}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                strokeWidth={WIDTH}
                strokeDasharray={`${dash} ${ROUND - dash}`}
                strokeDashoffset={offset}
                style={{ stroke: paint(part.color) }}
                className={cn(
                  'cursor-pointer transition-opacity',
                  shown && shown !== part && 'opacity-35',
                )}
                onClick={() => setPicked(shown === part ? null : part.label)}
                onPointerEnter={(event) =>
                  event.pointerType === 'mouse' && setPicked(part.label)
                }
                onPointerLeave={(event) =>
                  event.pointerType === 'mouse' && setPicked(null)
                }
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-9 text-center">
          <b className="text-lg font-bold leading-tight tabular-nums">
            {shown
              ? `${shown.percent.toLocaleString('id-ID')}%`
              : `Rp ${shortNumber(total)}`}
          </b>
          <span className="line-clamp-2 text-xs leading-tight text-muted-foreground">
            {shown?.label ?? 'Jumlah'}
          </span>
        </div>
      </div>
      <ul className="min-w-0 divide-y text-sm">
        {list.map((part) => (
          <li
            key={part.label}
            className={cn(
              'flex items-center gap-2.5 py-2',
              shown && shown !== part && 'opacity-50',
            )}
          >
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: paint(part.color) }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{part.label}</span>
              <span className="block text-xs tabular-nums text-muted-foreground">
                {part.percent.toLocaleString('id-ID')}%
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {rp(part.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
