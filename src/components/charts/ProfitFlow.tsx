import type { ProfitStep } from '@/domain/profit';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Tangga dari harga menu sampai laba bersih. Tiap potongan mulai dari ujung sisa sebelumnya. */
export default function ProfitFlow({
  steps,
  empty,
}: {
  steps: ProfitStep[];
  empty: string;
}) {
  if (!steps.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  const low = Math.min(0, ...steps.map((step) => step.from));
  const high = Math.max(1, ...steps.map((step) => step.to));
  const scale = (value: number) => ((value - low) / (high - low)) * 100;
  return (
    <ol className="space-y-3.5">
      {steps.map((step) => (
        <li key={step.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className={cn(step.total && 'font-semibold')}>
              {step.label}
            </span>
            <span
              className={cn(
                'shrink-0 tabular-nums',
                step.total && 'font-bold',
                step.total && step.value < 0 && 'text-destructive',
              )}
            >
              {rp(step.value)}
            </span>
          </div>
          <div aria-hidden="true" className="relative h-3 rounded bg-muted/70">
            <span
              className={cn(
                'absolute inset-y-0 rounded',
                !step.total
                  ? 'bg-rose-500'
                  : step.value < 0
                    ? 'bg-destructive'
                    : 'bg-primary',
              )}
              style={{
                left: `${scale(step.from)}%`,
                width: `max(3px, ${scale(step.to) - scale(step.from)}%)`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
