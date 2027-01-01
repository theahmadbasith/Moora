import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { Toaster as Sonner } from 'sonner';

const OFFSET = 'calc(var(--sat) + 4.75rem)';

/** Pemberitahuan singkat di bawah bilah atas. Bisa digeser untuk menutupnya. */
export const Toaster = () => (
  <Sonner
    position="top-center"
    visibleToasts={3}
    offset={{ top: OFFSET }}
    mobileOffset={{ top: OFFSET, left: '1rem', right: '1rem' }}
    icons={{
      success: (
        <CircleCheck className="size-5 text-emerald-600 dark:text-emerald-400" />
      ),
      error: (
        <CircleAlert className="size-5 text-rose-600 dark:text-rose-400" />
      ),
      warning: (
        <TriangleAlert className="size-5 text-amber-600 dark:text-amber-400" />
      ),
      info: <Info className="size-5 text-sky-600 dark:text-sky-400" />,
    }}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast:
          'flex w-full items-center gap-3 rounded-2xl border bg-popover px-4 py-3.5 font-sans text-popover-foreground shadow-modal sm:w-[24rem]',
        icon: 'grid size-5 shrink-0 place-items-center',
        content: 'min-w-0 flex-1',
        title: 'text-sm font-semibold leading-snug',
        description: 'mt-0.5 text-sm leading-snug text-muted-foreground',
        actionButton:
          'h-9 shrink-0 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground',
        cancelButton:
          'h-9 shrink-0 rounded-lg bg-muted px-3 text-sm font-semibold',
      },
    }}
  />
);
