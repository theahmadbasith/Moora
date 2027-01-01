import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Props {
  id: string;
  label?: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  className?: string;
}

const show = (value: number): string =>
  value ? String(value).replace('.', ',') : '';

/** Isian angka yang menerima koma, untuk takaran seperti 7,5 gram. */
export default function DecimalInput({
  id,
  label,
  value,
  onChange,
  suffix,
  className,
}: Props) {
  // Tulisan yang sedang diketik disimpan apa adanya supaya "7," tidak langsung menjadi "7".
  const [text, setText] = useState(() => show(value));
  const shown = (Number(text.replace(',', '.')) || 0) === value;
  return (
    <div className={cn('relative', className)}>
      <Input
        id={id}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        className={cn('h-12 tabular-nums', suffix && 'pr-16')}
        value={shown ? text : show(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const next = event.target.value
            .replace('.', ',')
            .replace(/[^\d,]/g, '')
            .replace(/(,\d{0,2}).*$/, '$1');
          setText(next);
          onChange(Number(next.replace(',', '.')) || 0);
        }}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          {suffix}
        </span>
      )}
    </div>
  );
}
