import * as React from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { PopPanel } from '@/components/ui/pop-panel';
import { cn } from '@/lib/utils';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface Props<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  /** Nama isian. Dibaca pembaca layar dan menjadi judul lembar di ponsel. */
  label: string;
  placeholder?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  invalid?: boolean;
  align?: 'start' | 'center' | 'end';
}

/** Daftar yang lebih panjang dari ini mendapat kotak pencarian. */
const SEARCH_FROM = 9;

/** Dropdown Moora. Menggantikan `<select>` bawaan agar tampilannya sama di semua perangkat. */
export function SelectBox<T extends string>({
  value,
  onChange,
  options,
  label,
  placeholder = 'Pilih',
  id,
  className,
  disabled,
  invalid,
  align,
}: Props<T>) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const list = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const listId = React.useId();
  const selected = options.find((option) => option.value === value);
  const searchable = options.length >= SEARCH_FROM;
  const words = query.trim().toLowerCase();
  const shown = words
    ? options.filter((option) =>
        `${option.label} ${option.hint ?? ''}`.toLowerCase().includes(words),
      )
    : options;

  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  React.useEffect(() => {
    if (!open) return;
    // Panel dipasang setelah render pertama, jadi fokus menunggu satu bingkai.
    const frame = requestAnimationFrame(() => {
      const current =
        list.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
        list.current?.querySelector<HTMLElement>('[role="option"]');
      current?.scrollIntoView({ block: 'nearest' });
      current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const choose = (next: T) => {
    onChange(next);
    toggle(false);
    trigger.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const items = [
      ...(list.current?.querySelectorAll<HTMLElement>(
        '[role="option"]:not(:disabled)',
      ) ?? []),
    ];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (step) {
      event.preventDefault();
      items[(at + step + items.length) % items.length].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1].focus();
    }
  };

  return (
    <PopPanel
      open={open}
      onOpenChange={toggle}
      title={label}
      align={align}
      className="w-max min-w-[max(var(--radix-popover-trigger-width),11rem)] max-w-[22rem]"
      trigger={
        <button
          ref={trigger}
          id={id}
          type="button"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            'group flex h-12 w-full min-w-0 items-center gap-2 rounded-xl border border-input bg-card px-3.5 text-left text-sm transition-[border-color,box-shadow]',
            'hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20',
            'aria-expanded:border-primary aria-expanded:ring-[3px] aria-expanded:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50',
            invalid && 'border-destructive',
            className,
          )}
        >
          {selected?.icon && (
            <span className="grid shrink-0 place-items-center [&_svg]:size-4">
              {selected.icon}
            </span>
          )}
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              !selected && 'text-muted-foreground',
            )}
          >
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180"
          />
        </button>
      }
    >
      <div onKeyDown={onKeyDown}>
        {searchable && (
          <div className="sticky top-0 z-10 bg-popover pb-2 max-sm:bg-background">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                inputMode="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari"
                aria-label={`Cari ${label.toLowerCase()}`}
                className="h-11 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-base outline-none focus:border-primary sm:text-sm"
              />
            </div>
          </div>
        )}
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          className="space-y-0.5"
        >
          {shown.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                disabled={option.disabled}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors',
                  'hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50',
                  active &&
                    'bg-primary/10 font-semibold text-primary hover:bg-primary/15 focus-visible:bg-primary/15',
                )}
              >
                {option.icon && (
                  <span className="grid size-5 shrink-0 place-items-center [&_svg]:size-4">
                    {option.icon}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block break-words leading-snug">
                    {option.label}
                  </span>
                  {option.hint && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {option.hint}
                    </span>
                  )}
                </span>
                <Check
                  aria-hidden="true"
                  className={cn('size-4 shrink-0', !active && 'invisible')}
                />
              </button>
            );
          })}
          {!shown.length && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Tidak ditemukan.
            </p>
          )}
        </div>
      </div>
    </PopPanel>
  );
}

/** Membuat pilihan dari daftar data yang punya id dan nama. `first` dipakai untuk pilihan "Semua". */
export function optionsOf(
  rows: readonly { id?: string | number; name: string }[],
  first?: string,
): SelectOption[] {
  const list = rows.map((row) => ({ value: String(row.id), label: row.name }));
  return first === undefined ? list : [{ value: '', label: first }, ...list];
}
