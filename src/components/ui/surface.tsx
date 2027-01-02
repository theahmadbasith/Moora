import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Kartu dasar semua halaman. */
export const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('min-w-0 rounded-2xl border bg-card shadow-card', className)}
    {...props}
  />
));
Card.displayName = 'Card';

interface SectionProps {
  title: string;
  note?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Kartu berjudul. Judul dan tombolnya tetap sebaris di semua lebar layar. */
export function SectionCard({
  title,
  note,
  icon: Icon,
  action,
  children,
  className,
  bodyClassName,
}: SectionProps) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="flex items-center gap-3 px-4 pb-1 pt-4 sm:px-5">
        {Icon && (
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <Icon className="size-[18px]" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold leading-tight">
            {title}
          </h2>
          {note && (
            <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
              {note}
            </p>
          )}
        </div>
        {action && (
          <div className="flex shrink-0 items-center gap-2">{action}</div>
        )}
      </div>
      <div className={cn('p-4 pt-3 sm:px-5 sm:pb-5', bodyClassName)}>
        {children}
      </div>
    </Card>
  );
}

const TONES = {
  /** Warna tema toko. */ tema: 'bg-primary/10 text-primary',
  hijau: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  kuning: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  merah: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  ungu: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  netral: 'bg-muted text-muted-foreground',
};
export type Tone = keyof typeof TONES;

interface StatProps {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  note?: React.ReactNode;
  className?: string;
}

/** Angka ringkasan. Ikon sebaris dengan nama, angkanya di bawah dan boleh mengecil bila panjang. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'tema',
  note,
  className,
}: StatProps) {
  return (
    <Card className={cn('flex flex-col gap-2 p-3.5 sm:p-4', className)}>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-lg sm:size-9',
            TONES[tone],
          )}
        >
          <Icon className="size-4 sm:size-[18px]" />
        </span>
        <span className="min-w-0 text-[13px] font-medium leading-tight text-muted-foreground">
          {label}
        </span>
      </div>
      <p className="break-words text-lg font-bold leading-tight tracking-tight tabular-nums sm:text-xl">
        {value}
      </p>
      {note && (
        <div className="text-xs leading-snug text-muted-foreground">{note}</div>
      )}
    </Card>
  );
}

/** Dua kolom di ponsel. Kartu terakhir melebar bila jumlahnya ganjil supaya barisnya penuh. */
export const StatGrid = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      'grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] max-md:[&>*:last-child:nth-child(odd)]:col-span-2',
      className,
    )}
  >
    {children}
  </div>
);

interface EmptyProps {
  icon: LucideIcon;
  title: string;
  note?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  note,
  action,
  className,
}: EmptyProps) {
  return (
    <div
      className={cn(
        'grid place-items-center rounded-2xl border border-dashed bg-card/60 px-6 py-12 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-4 grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary"
      >
        <Icon className="size-7" strokeWidth={1.75} />
      </span>
      <p className="text-balance font-semibold">{title}</p>
      {note && (
        <p className="mt-1 max-w-sm text-balance text-sm text-muted-foreground">
          {note}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Baris alat di atas daftar: pencarian melebar, penyaring dan tombol mengikuti di bawahnya pada ponsel. */
export const Toolbar = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      'mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center',
      className,
    )}
  >
    {children}
  </div>
);

export function StatusPill({
  tone = 'netral',
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
