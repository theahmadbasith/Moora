import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { change } from '@/domain/insight';
import { cn } from '@/lib/utils';

interface Props {
  now: number;
  before: number;
  /** Naik berarti buruk, misalnya diskon dan pengeluaran. */ lowerIsBetter?: boolean;
  label?: string;
}

/** Perubahan dari periode sebelumnya. Arah selalu ditunjukkan panah, bukan warna saja. */
export default function Delta({
  now,
  before,
  lowerIsBetter,
  label = 'dari sebelumnya',
}: Props) {
  const percent = change(now, before);
  if (percent === null)
    return (
      <span>
        {before === now ? 'Sama seperti sebelumnya' : 'Belum ada pembanding'}
      </span>
    );
  const good = lowerIsBetter ? percent < 0 : percent > 0;
  const Icon =
    percent === 0 ? Minus : percent > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 font-semibold tabular-nums',
          percent !== 0 &&
            (good
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'),
        )}
      >
        <Icon aria-hidden="true" className="size-3.5" />
        <span className="sr-only">
          {percent > 0 ? 'Naik' : percent < 0 ? 'Turun' : 'Tetap'}
        </span>
        {Math.abs(percent).toLocaleString('id-ID')}%
      </span>
      {label}
    </span>
  );
}
