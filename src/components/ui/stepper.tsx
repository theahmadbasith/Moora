import { Minus, Plus } from 'lucide-react';
import { digits } from '@/lib/money';
import { cn } from '@/lib/utils';

interface Props {
  name: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  className?: string;
}

/** Pengatur jumlah: tombol kurang, isian angka, dan tombol tambah. */
export function Stepper({
  name,
  value,
  onChange,
  min = 1,
  max = 999_999,
  className,
}: Props) {
  const set = (next: number) => onChange(Math.min(max, next));
  return (
    <div
      className={cn(
        'flex shrink-0 items-center rounded-xl border bg-card',
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Kurangi ${name}`}
        disabled={value <= min}
        onClick={() => set(value - 1)}
        className="grid size-11 place-items-center rounded-l-xl hover:bg-accent disabled:pointer-events-none disabled:opacity-35"
      >
        <Minus className="size-4" />
      </button>
      <input
        aria-label={`Jumlah ${name}`}
        inputMode="numeric"
        autoComplete="off"
        value={value || ''}
        onFocus={(event) => event.target.select()}
        onChange={(event) => set(digits(event.target.value))}
        className="h-11 w-14 bg-transparent text-center text-base font-semibold tabular-nums outline-none focus:bg-primary/5"
      />
      <button
        type="button"
        aria-label={`Tambah ${name}`}
        disabled={value >= max}
        onClick={() => set(value + 1)}
        className="grid size-11 place-items-center rounded-r-xl text-primary hover:bg-accent disabled:pointer-events-none disabled:opacity-35"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
