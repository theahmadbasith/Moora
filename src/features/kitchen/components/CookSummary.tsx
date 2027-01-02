import type { CookTotal } from '@/domain/kitchen';

/** Jumlah tiap menu yang harus dimasak. Digeser menyamping supaya tidak memakan tinggi papan pesanan. */
export default function CookSummary({ totals }: { totals: CookTotal[] }) {
  if (!totals.length) return null;
  return (
    <section
      aria-label="Ringkasan masak"
      className="flex shrink-0 items-stretch overflow-hidden rounded-2xl border bg-card"
    >
      <h2 className="grid shrink-0 place-items-center border-r px-3.5 text-sm font-semibold leading-tight sm:px-4">
        Harus dimasak
      </h2>
      <ul className="scrollbar-hide flex min-w-0 flex-1 gap-2 overflow-x-auto p-2">
        {totals.map((row) => (
          <li
            key={`${row.name}|${row.variant}`}
            className="flex shrink-0 items-center gap-2.5 rounded-xl bg-muted py-1.5 pl-1.5 pr-3.5"
          >
            <b className="grid h-9 min-w-9 place-items-center rounded-lg bg-primary px-1.5 text-lg tabular-nums text-primary-foreground">
              {row.quantity}
            </b>
            <span className="text-sm font-semibold leading-tight">
              {row.name}
              {row.variant && (
                <span className="block text-xs font-medium text-muted-foreground">
                  {row.variant}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
