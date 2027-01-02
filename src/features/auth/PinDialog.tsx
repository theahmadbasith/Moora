import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Delete, Loader2, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PIN_LENGTH } from '@/domain/pin';
import { cn } from '@/lib/utils';
import {
  pinRequest,
  usesPin,
  verifyPin,
  watchPin,
  type PinRequest,
} from './pin';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'hapus'];

/** Dipasang sekali di kerangka aplikasi dan muncul saat ada tindakan yang meminta PIN. */
export default function PinDialog() {
  const request = useSyncExternalStore(watchPin, pinRequest);
  return request ? <Ask key={request.title} request={request} /> : null;
}

function Ask({ request }: { request: PinRequest }) {
  const [pad] = useState(usesPin);
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async (value: string) => {
    if (busy || !value) return;
    setBusy(true);
    try {
      await verifyPin(value);
      request.answer(true);
    } catch (e) {
      setError((e as Error).message);
      setSecret('');
      setBusy(false);
    }
  };
  const press = (key: string) => {
    if (busy) return;
    setError('');
    if (key === 'hapus') {
      setSecret(secret.slice(0, -1));
      return;
    }
    const next = (secret + key).slice(0, PIN_LENGTH);
    setSecret(next);
    if (next.length === PIN_LENGTH) void check(next);
  };
  const pressed = useRef(press);
  useEffect(() => {
    pressed.current = press;
  });
  // Papan ketik USB tetap bisa dipakai tanpa memunculkan papan ketik layar.
  useEffect(() => {
    if (!pad) return;
    const onKey = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) pressed.current(event.key);
      else if (event.key === 'Backspace') pressed.current('hapus');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pad]);

  return (
    <Dialog open onOpenChange={(open) => !open && request.answer(false)}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="items-center text-center">
          <span
            aria-hidden="true"
            className="mb-1 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"
          >
            <LockKeyhole className="size-6" />
          </span>
          <DialogTitle>{request.title}</DialogTitle>
          <DialogDescription>
            {pad ? 'Masukkan PIN Anda.' : 'Masukkan PIN atau kata sandi Anda.'}
          </DialogDescription>
        </DialogHeader>
        {pad ? (
          <>
            <div
              role="status"
              aria-label={`${secret.length} dari ${PIN_LENGTH} angka terisi`}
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
                      i < secret.length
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
                    onClick={() => press(key)}
                    className="grid h-16 place-items-center rounded-2xl bg-muted text-2xl font-semibold tabular-nums transition-colors hover:bg-accent active:bg-primary active:text-primary-foreground disabled:opacity-50"
                  >
                    {key === 'hapus' ? <Delete className="size-6" /> : key}
                  </button>
                ) : (
                  <span key="kosong" />
                ),
              )}
            </div>
          </>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void check(secret);
            }}
          >
            <Input
              type="password"
              aria-label="PIN atau kata sandi"
              autoComplete="current-password"
              className="h-12 text-center text-base"
              value={secret}
              onChange={(event) => {
                setError('');
                setSecret(event.target.value);
              }}
            />
            <Problem text={error} />
            <Button
              type="submit"
              className="h-12 w-full"
              disabled={busy || !secret}
            >
              {busy && <Loader2 className="animate-spin" />}Lanjutkan
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

const Problem = ({ text }: { text: string }) => (
  <p
    role="alert"
    className="min-h-5 text-center text-sm font-medium text-destructive"
  >
    {text}
  </p>
);
