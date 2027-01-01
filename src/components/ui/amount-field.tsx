import { Input } from '@/components/ui/input';
import { digits } from '@/lib/money';
import { cn } from '@/lib/utils';

export type AmountType = 'nominal' | 'percentage';
interface Props {
  id: string;
  label: string;
  type: AmountType;
  value: number;
  onChange: (type: AmountType, value: number) => void;
}

/** Isian potongan dengan pilihan rupiah atau persen. Berganti satuan mengosongkan nilainya supaya Rp50 tidak menjadi 50%. */
export function AmountField({ id, label, type, value, onChange }: Props) {
  return (
    <div className="flex h-12 overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20">
      <div
        role="radiogroup"
        aria-label={`Satuan ${label.toLowerCase()}`}
        className="flex shrink-0 gap-1 border-r p-1"
      >
        {(['nominal', 'percentage'] as const).map((unit) => (
          <button
            key={unit}
            type="button"
            role="radio"
            aria-checked={type === unit}
            onClick={() => onChange(unit, 0)}
            className={cn(
              'w-11 rounded-lg text-sm font-semibold transition-colors',
              type === unit
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent',
            )}
          >
            {unit === 'nominal' ? 'Rp' : '%'}
          </button>
        ))}
      </div>
      <Input
        id={id}
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        className="h-full border-0 bg-transparent text-base font-semibold tabular-nums shadow-none focus-visible:ring-0"
        value={value ? value.toLocaleString('id-ID') : ''}
        onChange={(event) =>
          onChange(
            type,
            type === 'percentage'
              ? Math.min(100, digits(event.target.value))
              : digits(event.target.value),
          )
        }
      />
    </div>
  );
}
