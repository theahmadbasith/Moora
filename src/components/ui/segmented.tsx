import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

interface Props<T extends string> {
  value: T;
  onChange: (value: NoInfer<T>) => void;
  options: readonly SegmentOption<NoInfer<T>>[];
  label: string;
  className?: string;
  /** Isi lebar yang tersedia dengan kolom sama lebar. */
  fill?: boolean;
  /** `tab` untuk berpindah isi halaman, `pilihan` untuk mengubah nilai. */
  as?: 'tab' | 'pilihan';
}

/** Tombol pilihan sebaris. Bila tidak muat, barisnya digeser dan pilihan aktif selalu terlihat. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  fill,
  as = 'pilihan',
}: Props<T>) {
  const box = React.useRef<HTMLDivElement>(null);
  const [edge, setEdge] = React.useState({ left: false, right: false });
  const tab = as === 'tab';

  const measure = React.useCallback(() => {
    const el = box.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((current) =>
      current.left === left && current.right === right
        ? current
        : { left, right },
    );
  }, []);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[data-active="true"]');
    if (active)
      el.scrollTo({
        left: active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2,
      });
    measure();
  }, [value, options.length, measure]);
  React.useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [measure]);

  const mask =
    edge.left || edge.right
      ? `linear-gradient(to right, ${edge.left ? 'transparent, #000 28px' : '#000'}, ${edge.right ? '#000 calc(100% - 28px), transparent' : '#000'})`
      : undefined;

  return (
    <div
      className={cn(
        'min-w-0 max-w-full rounded-xl border bg-card p-1 shadow-sm',
        fill ? 'w-full' : 'w-fit',
        className,
      )}
    >
      <div
        ref={box}
        role={tab ? 'tablist' : 'group'}
        aria-label={label}
        onScroll={measure}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className={cn(
          'scrollbar-hide relative flex gap-1 overflow-x-auto overscroll-x-contain rounded-lg',
          fill && 'sm:grid sm:auto-cols-fr sm:grid-flow-col',
        )}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role={tab ? 'tab' : undefined}
              aria-selected={tab ? active : undefined}
              aria-pressed={tab ? undefined : active}
              data-active={active}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0',
                fill && 'max-sm:flex-1',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {option.icon}
              {option.label}
              {option.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs font-bold tabular-nums leading-5',
                    active ? 'bg-white/20' : 'bg-muted',
                  )}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TileProps<T extends string> {
  value: T;
  onChange: (value: NoInfer<T>) => void;
  options: readonly (SegmentOption<NoInfer<T>> & { hint?: string })[];
  label: string;
  /** Jumlah kolom tetap supaya tidak ada pilihan yang tertinggal sendiri di baris terakhir. */
  columns?: 2 | 3 | 4;
  className?: string;
}

const COLUMNS = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

/** Pilihan berbentuk kartu, untuk pengaturan yang perlu ikon atau keterangan. */
export function ChoiceTiles<T extends string>({
  value,
  onChange,
  options,
  label,
  columns = 2,
  className,
}: TileProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('grid gap-2', COLUMNS[columns], className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-sm font-medium leading-tight transition-colors [&_svg]:size-5',
              active
                ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                : 'bg-card hover:border-primary/40 hover:bg-accent',
            )}
          >
            {option.icon}
            {option.label}
            {option.hint && (
              <span className="text-xs font-normal text-muted-foreground">
                {option.hint}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
