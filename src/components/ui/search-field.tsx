import * as React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'onChange' | 'value'
> {
  value: string;
  onChange: (value: string) => void;
  label: string;
  end?: React.ReactNode;
}

/** Kotak pencarian dengan tombol hapus dan tempat untuk tombol pindai. */
export const SearchField = React.forwardRef<HTMLInputElement, Props>(
  ({ value, onChange, label, end, className, ...props }, ref) => (
    <div className={cn('relative min-w-0', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={ref}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-12 w-full rounded-xl border border-input bg-card pl-11 text-base outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/20 sm:text-sm',
          end ? 'pr-[5.5rem]' : 'pr-11',
        )}
        {...props}
      />
      <div className="absolute right-1 top-1 flex">
        {value && (
          <button
            type="button"
            aria-label="Hapus pencarian"
            className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-accent"
            onClick={() => onChange('')}
          >
            <X className="size-4" />
          </button>
        )}
        {end}
      </div>
    </div>
  ),
);
SearchField.displayName = 'SearchField';
