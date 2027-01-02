import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import {
  CLOSE_BUTTON,
  focusFrame,
  MODAL_FRAME,
  OVERLAY,
  splitClasses,
} from '@/components/ui/modal-frame';
import {
  SheetHandle,
  useGhostExit,
  useSheetDrag,
} from '@/components/ui/modal-motion';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;

const DialogPortal = DialogPrimitive.Portal;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  const veil = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => veil.current!);
  useGhostExit(veil, 'overlay');
  return (
    <DialogPrimitive.Overlay
      ref={veil}
      className={cn(OVERLAY, className)}
      {...props}
    />
  );
});
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface DialogContentProps extends React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  /** Untuk layar penuh yang punya tombol tutup sendiri. */
  hideClose?: boolean;
  /** Dimatikan untuk layar penuh yang tidak boleh tertutup karena tergeser. */
  handle?: boolean;
}

const DialogFrame = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      hideClose,
      handle = true,
      onOpenAutoFocus,
      ...props
    },
    ref,
  ) => {
    const frame = React.useRef<HTMLDivElement>(null);
    React.useImperativeHandle(ref, () => frame.current!);
    useSheetDrag(frame, handle);
    useGhostExit(frame);
    const classes = splitClasses(className);
    return (
      <DialogPrimitive.Content
        ref={frame}
        tabIndex={-1}
        className={cn(MODAL_FRAME, classes.frame)}
        onOpenAutoFocus={(event) =>
          onOpenAutoFocus ? onOpenAutoFocus(event) : focusFrame(event, frame)
        }
        {...props}
      >
        {handle && <SheetHandle />}
        <div className={cn(classes.body)}>{children}</div>
        {!hideClose && (
          <DialogPrimitive.Close className={CLOSE_BUTTON}>
            <X className="size-4" />
            <span className="sr-only">Tutup</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    );
  },
);
DialogFrame.displayName = 'DialogFrame';

/** Bingkai dipasang terpisah supaya hook geser dan animasinya hidup hanya selama modal terbuka. */
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>((props, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogFrame ref={ref} {...props} />
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex flex-col space-y-1.5 pr-10 text-left', className)}
    {...props}
  />
);
DialogHeader.displayName = 'DialogHeader';

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
      className,
    )}
    {...props}
  />
);
DialogFooter.displayName = 'DialogFooter';

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      'text-lg font-semibold leading-tight tracking-tight',
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
