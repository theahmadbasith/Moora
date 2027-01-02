import { useState, useSyncExternalStore } from 'react';
import { Loader2, LockKeyhole } from 'lucide-react';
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
import PinPad, { Problem } from './PinPad';
import {
  pinRequest,
  usesPin,
  verifyPin,
  watchPin,
  type PinRequest,
} from './pin';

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
            <PinPad value={secret} busy={busy} error={error} onPress={press} />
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
