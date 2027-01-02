import * as SheetPrimitive from '@radix-ui/react-dialog';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import * as React from 'react';

import { CLOSE_BUTTON, focusFrame, OVERLAY } from '@/components/ui/modal-frame';
import {
  SheetHandle,
  useGhostExit,
  useSheetDrag,
} from '@/components/ui/modal-motion';
import { useIsPhone } from '@/hooks/use-media';
import { cn } from '@/lib/utils';

const Sheet = SheetPrimitive.Root;

const SheetTrigger = SheetPrimitive.Trigger;

const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  const veil = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => veil.current!);
  useGhostExit(veil, 'overlay');
  return (
    <SheetPrimitive.Overlay
      ref={veil}
      className={cn(OVERLAY, className)}
      {...props}
    />
  );
});
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  'fixed z-50 flex flex-col overflow-hidden bg-card text-card-foreground shadow-modal outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:duration-300',
  {
    variants: {
      side: {
        bottom:
          'inset-x-0 bottom-0 max-h-[calc(100dvh-var(--sat)-0.75rem)] rounded-t-3xl border-t pb-[--sab] data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
        right:
          'inset-y-0 right-0 h-full w-full border-l pb-[--sab] pt-[--sat] data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-md',
      },
    },
    defaultVariants: {
      side: 'right',
    },
  },
);

interface SheetContentProps
  extends
    React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  hideClose?: boolean;
}

const SheetFrame = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(
  (
    {
      side: wanted = 'right',
      className,
      children,
      hideClose = false,
      onOpenAutoFocus,
      ...props
    },
    ref,
  ) => {
    // Panel samping di tablet menjadi lembar bawah di ponsel, supaya cara menutupnya sama dengan modal lain.
    const phone = useIsPhone();
    const side = phone ? 'bottom' : wanted;
    const frame = React.useRef<HTMLDivElement>(null);
    React.useImperativeHandle(ref, () => frame.current!);
    useSheetDrag(frame);
    useGhostExit(frame);
    return (
      <SheetPrimitive.Content
        ref={frame}
        tabIndex={-1}
        className={cn(
          sheetVariants({ side }),
          className,
          phone && wanted === 'right' && 'h-[88dvh] w-full max-w-none',
        )}
        onOpenAutoFocus={(event) =>
          onOpenAutoFocus ? onOpenAutoFocus(event) : focusFrame(event, frame)
        }
        {...props}
      >
        {side === 'bottom' && <SheetHandle />}
        {children}
        {!hideClose && (
          <SheetPrimitive.Close
            className={cn(
              CLOSE_BUTTON,
              side === 'right' && 'top-[calc(0.75rem+var(--sat))]',
            )}
          >
            <X className="size-4" />
            <span className="sr-only">Tutup</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    );
  },
);
SheetFrame.displayName = 'SheetFrame';

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>((props, ref) => (
  <SheetPortal>
    <SheetOverlay />
    <SheetFrame ref={ref} {...props} />
  </SheetPortal>
));
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex flex-col space-y-2 pr-10 text-left', className)}
    {...props}
  />
);
SheetHeader.displayName = 'SheetHeader';

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn('text-lg font-semibold text-foreground', className)}
    {...props}
  />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
