import { Dices } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PIN_LENGTH, pinProblem, randomPin } from '@/domain/pin';

/** PIN kasir diatur admin. Terlihat saat diisi supaya bisa langsung diberitahukan ke kasirnya. */
export default function PinField({
  id,
  existing,
  note = 'Untuk masuk, buka dan tutup shift, serta kas kecil.',
  value,
  onChange,
}: {
  id: string;
  existing: boolean;
  note?: string;
  value: string;
  onChange: (pin: string) => void;
}) {
  const problem = value.length === PIN_LENGTH ? pinProblem(value) : null;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {existing ? 'PIN baru (opsional)' : `PIN (${PIN_LENGTH} angka)`}
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          className="h-12 tabular-nums tracking-[0.2em]"
          inputMode="numeric"
          autoComplete="off"
          maxLength={PIN_LENGTH}
          aria-describedby={`${id}-note`}
          value={value}
          onChange={(e) =>
            onChange(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))
          }
        />
        <button
          type="button"
          aria-label="Buat PIN acak"
          onClick={() => onChange(randomPin())}
          className="grid size-12 shrink-0 place-items-center rounded-xl border text-primary hover:bg-primary/10"
        >
          <Dices className="size-5" />
        </button>
      </div>
      <p
        id={`${id}-note`}
        className={
          problem ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
        }
      >
        {problem ?? note}
      </p>
    </div>
  );
}
