import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { clock } from '@/data/attendance';
import { clockRule, placeProblem } from '@/domain/attendance';
import type { Employee } from '@/domain/payroll';
import { PIN_LENGTH } from '@/domain/pin';
import PinPad from '@/features/auth/PinPad';
import type { Outlet } from '@/hooks/db-hooks';
import { cameraError, openCamera, takePhoto } from '@/lib/camera';
import { currentLocation, type Fix } from '@/lib/location';
import { hapticVibrate } from '@/lib/native';
import { cn } from '@/lib/utils';

export interface ClockRequest {
  person: Employee;
  side: 'in' | 'out';
  outletId: string;
  date: string;
}

/** Absen: wajah di kamera, posisi perangkat, lalu PIN karyawan. Terkirim sendiri setelah angka terakhir. */
export default function ClockDialog({
  request,
  outlet,
  onClose,
}: {
  request: ClockRequest;
  outlet?: Outlet;
  onClose: () => void;
}) {
  const { person, side } = request;
  const rule = clockRule(outlet);
  const needsPlace = !!rule.point;
  const video = useRef<HTMLVideoElement>(null);
  const [cameraState, setCameraState] = useState('');
  const [ready, setReady] = useState(!rule.photo);
  const [place, setPlace] = useState<Fix | null>(null);
  const [placeError, setPlaceError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!rule.photo) return;
    let stream: MediaStream | undefined;
    let alive = true;
    setCameraState('');
    openCamera('user').then(
      (opened) => {
        stream = opened;
        if (!alive || !video.current)
          return opened.getTracks().forEach((track) => track.stop());
        video.current.srcObject = opened;
        void video.current.play().catch(() => undefined);
      },
      (e) => {
        if (alive) setCameraState(cameraError(e));
      },
    );
    return () => {
      alive = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [rule.photo, attempt]);

  useEffect(() => {
    if (!needsPlace) return;
    let alive = true;
    setPlaceError('');
    currentLocation().then(
      (found) => {
        if (alive) setPlace(found);
      },
      (e) => {
        if (alive) setPlaceError((e as Error).message);
      },
    );
    return () => {
      alive = false;
    };
  }, [needsPlace, attempt]);

  const far = place ? placeProblem(rule, place) : null;
  const blocked = cameraState || placeError || far;
  const waiting = !ready || (needsPlace && !place);

  const send = async (value: string) => {
    setBusy(true);
    try {
      const photo = rule.photo ? takePhoto(video.current!) : null;
      await clock({ ...request, pin: value, photo, at: place });
      void hapticVibrate(60);
      toast.success(
        side === 'in'
          ? `${person.name} sudah absen masuk.`
          : `${person.name} sudah absen pulang.`,
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setPin('');
      setBusy(false);
    }
  };
  const press = (key: string) => {
    if (busy || blocked || waiting) return;
    setError('');
    if (key === 'hapus') return setPin(pin.slice(0, -1));
    const next = (pin + key).slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length === PIN_LENGTH) void send(next);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className={cn('max-w-sm', rule.photo && 'md:max-w-2xl')}>
        <DialogHeader className="text-left">
          <DialogTitle>
            {side === 'in' ? 'Absen masuk' : 'Absen pulang'}: {person.name}
          </DialogTitle>
          <DialogDescription>
            Jam diambil dari server saat PIN diterima.
          </DialogDescription>
        </DialogHeader>
        <div
          className={cn('grid gap-4', rule.photo && 'md:grid-cols-2 md:gap-6')}
        >
          {rule.photo && (
            <div className="relative mx-auto aspect-square w-full max-w-[13rem] overflow-hidden rounded-3xl bg-slate-900 md:max-w-none">
              <video
                ref={video}
                muted
                playsInline
                aria-label="Kamera depan"
                onLoadedData={() => setReady(true)}
                className="size-full -scale-x-100 object-cover"
              />
              {!ready && (
                <span className="absolute inset-0 grid place-items-center text-white">
                  {cameraState ? (
                    <Camera className="size-8 opacity-70" />
                  ) : (
                    <Loader2 className="size-7 animate-spin" />
                  )}
                </span>
              )}
            </div>
          )}
          <div className="space-y-3">
            {needsPlace && (
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                {place || placeError ? (
                  <MapPin className="size-4 shrink-0" />
                ) : (
                  <Loader2 className="size-4 shrink-0 animate-spin" />
                )}
                {place
                  ? far
                    ? 'Di luar outlet'
                    : 'Di dalam jarak outlet'
                  : placeError
                    ? 'Lokasi belum terbaca'
                    : 'Membaca lokasi'}
              </p>
            )}
            {blocked ? (
              <div className="grid min-h-48 place-content-center gap-4 text-center">
                <p role="alert" className="text-sm font-medium">
                  {blocked}
                </p>
                <Button
                  variant="outline"
                  className="h-12"
                  onClick={() => {
                    setPlace(null);
                    setAttempt(attempt + 1);
                  }}
                >
                  Coba lagi
                </Button>
              </div>
            ) : (
              <PinPad
                compact
                value={pin}
                busy={busy || waiting}
                error={error}
                onPress={press}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
