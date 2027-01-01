import { cn } from '@/lib/utils';

const Block = ({ className }: { className: string }) => (
  <div
    className={cn('animate-pulse rounded-xl bg-muted-foreground/10', className)}
  />
);

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Memuat" className="space-y-4">
      <div className="flex gap-2">
        <Block className="h-12 flex-1" />
        <Block className="h-12 w-36" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Block key={i} className="h-24" />
        ))}
      </div>
    </div>
  );
}

export function CashierSkeleton() {
  return (
    <div role="status" aria-label="Memuat kasir" className="flex gap-4">
      <div className="min-w-0 flex-1 space-y-3">
        <Block className="h-12" />
        <div className="flex gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Block key={i} className="h-11 w-24" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Block key={i} className="h-44" />
          ))}
        </div>
      </div>
      <Block className="hidden h-[70vh] w-80 shrink-0 md:block lg:w-96" />
    </div>
  );
}
