import * as React from 'react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface FieldProps {
  label: string;
  note?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}

/** Isian formulir: nama di atas, keterangan di bawah. */
export function Field({
  label,
  note,
  htmlFor,
  children,
  className,
}: FieldProps) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {note && <p className="mt-1.5 text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

interface SwitchRowProps {
  label: string;
  note?: string;
  icon?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

/** Baris sakelar. Seluruh barisnya bisa diketuk. */
export function SwitchRow({
  label,
  note,
  icon,
  checked,
  disabled,
  onChange,
  className,
}: SwitchRowProps) {
  return (
    <label
      className={cn(
        'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3.5 py-3',
        disabled && 'cursor-not-allowed bg-muted/50',
        className,
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&_svg]:size-[18px]"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm font-medium leading-snug',
            disabled && 'text-muted-foreground',
          )}
        >
          {label}
        </span>
        {note && (
          <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">
            {note}
          </span>
        )}
      </span>
      <Switch
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </label>
  );
}
