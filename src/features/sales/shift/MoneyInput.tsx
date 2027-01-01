import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { digits } from '@/lib/money';

/** `null` berarti belum diisi, berbeda dengan nol. */
export default function MoneyInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
          Rp
        </span>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          className="h-14 pl-12 text-xl font-semibold tabular-nums"
          value={value === null ? '' : value.toLocaleString('id-ID')}
          onChange={(e) => setOrClear(e.target.value, onChange)}
        />
      </div>
    </div>
  );
}
const setOrClear = (text: string, onChange: (v: number | null) => void) =>
  onChange(/\d/.test(text) ? Math.min(digits(text), 999_999_999) : null);
