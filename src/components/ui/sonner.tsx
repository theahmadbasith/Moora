import { Toaster as Sonner } from 'sonner';
import { useAppConfig } from '@/lib/app-config';

const offset = 'calc(var(--sat) + 4.75rem)';

export function Toaster() {
  const dark = useAppConfig().theme === 'dark';
  return (
    <Sonner
      theme={dark ? 'dark' : 'light'}
      position="top-right"
      richColors
      closeButton
      visibleToasts={3}
      offset={{ top: offset, right: '1rem' }}
      mobileOffset={{ top: offset, left: '1rem', right: '1rem' }}
      toastOptions={{ style: { fontFamily: 'inherit' } }}
    />
  );
}
