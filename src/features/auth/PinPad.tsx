import { useEffect, useRef } from 'react';
import { Delete, Loader2 } from 'lucide-react';
import { PIN_LENGTH } from '@/domain/pin';
import { cn } from '@/lib/utils';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'hapus'];

interface Props {
  value: string;
  busy: boolean;
  error: string;
  /** Satu angka, atau "hapus". */
  onPress: (key: string) => void;
  compact?: boolean;
}

/** Papan angka di layar. Papan ketik perangkat tidak pernah muncul, tetapi papan ketik USB tetap bisa dipakai. */
export default function PinPad({
  value,
  busy,
  error,
  onPress,
  compact,
}: Props) {
  const pressed = useRef(onPress);
  useEffect(() => {
    pressed.current = onPress;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) pressed.current(event.key);
      else if (event.key === 'Backspace') pressed.current('hapus');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="space-y-3">
      <div
        role="status"
        aria-label={`${value.length} dari ${PIN_LENGTH} angka terisi`}
        className="flex h-8 items-center justify-center gap-3.5"
      >
        {busy ? (
          <Loader2 className="size-6 animate-spin text-primary" />
        ) : (
          Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span
              key={i}
              className={cn(
                'size-3.5 rounded-full border-2 transition-colors',
                i < value.length
                  ? 'border-primary bg-primary'
                  : 'border-muted-foreground/40',
              )}
            />
          ))
        )}
      </div>
      <Problem text={error} />
      <div className="mx-auto grid w-full max-w-[17rem] grid-cols-3 gap-2.5">
        {KEYS.map((key) =>
          key ? (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-label={key === 'hapus' ? 'Hapus angka' : key}
              onClick={() => onPress(key)}
              className={cn(
                'grid place-items-center rounded-2xl bg-muted text-2xl font-semibold tabular-nums transition-colors hover:bg-accent active:bg-primary active:text-primary-foreground disabled:opacity-50',
                compact ? 'h-12' : 'h-16',
              )}
            >
              {key === 'hapus' ? <Delete className="size-6" /> : key}
            </button>
          ) : (
            <span key="kosong" />
          ),
        )}
      </div>
    </div>
  );
}

export const Problem = ({ text }: { text: string }) => (
  <p
    role="alert"
    className="min-h-5 text-center text-sm font-medium text-destructive"
  >
    {text}
  </p>
);
