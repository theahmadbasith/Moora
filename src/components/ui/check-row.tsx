import * as React from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  end?: React.ReactNode;
  className?: string;
}

/** Baris centang. Seluruh barisnya bisa diketuk. */
export function CheckRow({
  checked,
  onChange,
  children,
  end,
  className,
}: Props) {
  return (
    <label
      className={cn(
        'flex min-h-12 cursor-pointer items-center gap-3 px-3 font-normal transition-colors hover:bg-accent/60',
        className,
      )}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {end}
    </label>
  );
}
