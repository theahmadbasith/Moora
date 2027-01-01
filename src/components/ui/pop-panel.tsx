import * as React from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useIsPhone } from '@/hooks/use-media';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Judul lembar bawah di ponsel, sekaligus nama panel untuk pembaca layar. */
  title: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  align?: 'start' | 'center' | 'end';
}

/** Panel melayang di tablet dan komputer, lembar bawah di ponsel. Dipakai semua pemilih. */
export function PopPanel({
  open,
  onOpenChange,
  title,
  trigger,
  children,
  className,
  align = 'start',
}: Props) {
  const phone = useIsPhone();

  if (phone) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          hideClose
          className="flex max-h-[80dvh] flex-col gap-0 p-0"
        >
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30"
          />
          <SheetTitle className="shrink-0 px-5 pb-2 pt-3 text-base">
            {title}
          </SheetTitle>
          <SheetDescription className="sr-only">{title}</SheetDescription>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
            {children}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        aria-label={title}
        collisionPadding={12}
        className={cn(
          'max-h-[var(--radix-popover-content-available-height)] w-auto overflow-y-auto overscroll-contain rounded-xl p-2',
          className,
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
