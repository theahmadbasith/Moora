import { parts } from '@/domain/insight';
import type { Rank } from '@/domain/sales';
import { rp } from '@/lib/money';

const paint = (color: number | null): string =>
  color === null
    ? 'hsl(var(--muted-foreground) / 0.5)'
    : `var(--series-${color + 1})`;

/** Porsi dari keseluruhan dalam satu batang. Lebih mudah dibandingkan daripada lingkaran. */
export default function ShareBar({
  rows,
  label,
  empty,
}: {
  rows: Rank[];
  label: string;
  empty: string;
}) {
  const list = parts(rows);
  if (!list.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  return (
    <div>
      <div
        role="img"
        aria-label={`${label}: ${list.map((part) => `${part.label} ${part.percent}%`).join(', ')}`}
        className="flex h-4 gap-0.5 overflow-hidden rounded-md"
      >
        {list.map((part) => (
          <span
            key={part.label}
            title={`${part.label}, ${rp(part.value)}`}
            className="min-w-1 first:rounded-l-md last:rounded-r-md"
            style={{
              flexGrow: part.value,
              flexBasis: 0,
              background: paint(part.color),
            }}
          />
        ))}
      </div>
      <ul className="mt-4 divide-y text-sm">
        {list.map((part) => (
          <li key={part.label} className="flex items-center gap-3 py-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: paint(part.color) }}
            />
            <span className="min-w-0 flex-1 truncate">{part.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {rp(part.value)}
            </span>
            <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">
              {part.percent.toLocaleString('id-ID')}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
