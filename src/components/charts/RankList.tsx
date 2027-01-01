import type { Rank } from '@/domain/sales';

interface Props {
  rows: Rank[];
  format: (row: Rank) => string;
  detail?: (row: Rank) => string;
  limit?: number;
  empty: string;
}

/** Peringkat dengan batang. Nilainya tertulis, batangnya hanya membantu membandingkan. */
export default function RankList({
  rows,
  format,
  detail,
  limit = 6,
  empty,
}: Props) {
  if (!rows.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ol className="space-y-3.5">
      {rows.slice(0, limit).map((row, index) => (
        <li
          key={row.key}
          className="grid grid-cols-[1.5rem_1fr] items-start gap-x-2.5"
        >
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-md bg-muted text-xs font-semibold tabular-nums text-muted-foreground"
          >
            {index + 1}
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{row.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">
                {format(row)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[var(--series-1)]"
                style={{ width: `${Math.max(1.5, (row.value / max) * 100)}%` }}
              />
            </div>
            {detail && (
              <p className="mt-1 text-xs text-muted-foreground">
                {detail(row)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
