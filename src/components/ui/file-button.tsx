import * as React from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  onPick: (file: File) => void;
  accept?: string;
  icon?: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'outline' | 'default' | 'secondary' | 'ghost';
  className?: string;
  /** Membuka kamera langsung di ponsel. */
  capture?: 'environment' | 'user';
}

/** Tombol pilih berkas. Berkas yang sama bisa dipilih lagi setelah gagal. */
export function FileButton({
  label,
  onPick,
  accept = 'image/*',
  icon = <Upload />,
  busy,
  disabled,
  variant = 'outline',
  className,
  capture,
}: Props) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={cn('h-12', className)}
        disabled={busy || disabled}
        onClick={() => input.current?.click()}
      >
        {busy ? <Loader2 className="animate-spin" /> : icon}
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={label}
        accept={accept}
        capture={capture}
        disabled={busy || disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
    </>
  );
}
