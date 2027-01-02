import { useEffect, useRef, useState } from 'react';
import {
  CameraOff,
  Flashlight,
  ImageUp,
  Loader2,
  RotateCw,
  SwitchCamera,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FileButton } from '@/components/ui/file-button';
import { Slider } from '@/components/ui/slider';
import { hapticVibrate } from '@/lib/native';
import { hasNativeBridge, scanNative } from '@/lib/native-bridge';
import { frameReader, readCodeImage, type CodeKind } from '@/lib/read-code';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  kind?: CodeKind;
  onClose: () => void;
  onScan: (code: string) => void;
}
const PROMPT = {
  barcode: 'Arahkan kamera ke barcode atau QR',
  qr: 'Arahkan kamera ke kode QR',
};
const EVERY_MS = 120;

/** Android memakai kamera native. Windows dan browser memakai kamera web. */
export default function CodeScanner({ open, ...props }: Props) {
  if (!open) return null;
  return hasNativeBridge() ? (
    <NativeScanner {...props} />
  ) : (
    <WebScanner {...props} />
  );
}
type Inner = Omit<Props, 'open'>;

function NativeScanner({ kind = 'barcode', onClose, onScan }: Inner) {
  const latest = useRef({ onClose, onScan });
  latest.current = { onClose, onScan };
  useEffect(() => {
    scanNative(PROMPT[kind], kind === 'qr')
      .then(
        (code) => {
          if (code) latest.current.onScan(code);
        },
        (e) => {
          toast.error((e as Error).message);
        },
      )
      .finally(() => latest.current.onClose());
  }, [kind]);
  return null;
}

/** Kamera gagal karena alasan yang hilang bila permintaannya dilonggarkan, misalnya resolusi atau sisi kamera. */
const RETRY_WITH_LESS = new Set([
  'OverconstrainedError',
  'NotReadableError',
  'AbortError',
  'NotFoundError',
  'TypeError',
]);

function cameraError(e: unknown): string {
  if (!window.isSecureContext)
    return 'Kamera hanya bisa dibuka lewat alamat https. Buka Moora dari alamat https, atau ambil kode dari gambar.';
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Izin kamera ditolak. Ketuk ikon gembok di samping alamat, izinkan kamera, lalu coba lagi.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'Kamera tidak ditemukan di perangkat ini.';
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'Kamera sedang dipakai aplikasi lain. Tutup dulu aplikasinya.';
  return 'Kamera tidak bisa dibuka.';
}

async function openCamera(side: 'environment' | 'user'): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new DOMException('', 'NotFoundError');
  const wishes: (MediaTrackConstraints | true)[] = [
    {
      facingMode: { ideal: side },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
    { facingMode: { ideal: side } },
    true,
  ];
  let last: unknown;
  for (const video of wishes) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (e) {
      last = e;
      if (!RETRY_WITH_LESS.has((e as DOMException)?.name)) break;
    }
  }
  throw last;
}

interface CameraSkills {
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
  focusMode?: string[];
}

function WebScanner({ kind = 'barcode', onClose, onScan }: Inner) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef({ onClose, onScan });
  latest.current = { onClose, onScan };
  const [side, setSide] = useState<'environment' | 'user'>('environment');
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [cameras, setCameras] = useState(1);
  const [light, setLight] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const done = useRef(false);

  const accept = (code: string) => {
    if (done.current) return;
    done.current = true;
    void new Audio('/beep.mp3').play().catch(() => {});
    void hapticVibrate(80);
    latest.current.onScan(code);
    latest.current.onClose();
  };
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let stream: MediaStream | undefined;
    let close = () => {};
    setError('');
    setLight(false);
    setZoom(1);
    setTrack(null);
    const finish = () => {
      stream?.getTracks().forEach((t) => t.stop());
      close();
    };
    const start = async () => {
      stream = await openCamera(side);
      if (!alive) return finish();
      const view = video.current!;
      view.srcObject = stream;
      // Browser membatalkan play() bila layar sempat tersembunyi. Gambar tetap berjalan lewat autoplay.
      await view.play().catch((e) => {
        if ((e as DOMException).name !== 'AbortError') throw e;
      });
      if (!alive) return finish();
      const live = stream.getVideoTracks()[0];
      setTrack(live);
      // Kamera yang dicabut atau diambil aplikasi lain memberi tahu pengguna, bukan membeku.
      live.onended = () => {
        if (alive) setError('Kamera terputus. Ketuk Coba lagi.');
      };
      const skills = (live.getCapabilities?.() ?? {}) as CameraSkills;
      if (skills.focusMode?.includes('continuous'))
        void live
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          })
          .catch(() => {});
      void navigator.mediaDevices.enumerateDevices().then(
        (list) => {
          if (alive)
            setCameras(list.filter((d) => d.kind === 'videoinput').length);
        },
        () => {},
      );
      const reader = await frameReader(kind);
      close = reader.close;
      if (!alive) return finish();
      const look = async () => {
        const code =
          view.videoWidth && !document.hidden
            ? await reader.read(view).catch(() => null)
            : null;
        if (!alive) return;
        if (code) {
          alive = false;
          acceptRef.current(code);
          return;
        }
        timer = setTimeout(() => void look(), EVERY_MS);
      };
      void look();
    };
    start().catch((e) => {
      finish();
      if (alive) setError(cameraError(e));
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      finish();
    };
  }, [side, kind, attempt]);

  const skills = (track?.getCapabilities?.() ?? {}) as CameraSkills;
  const toggleLight = () =>
    void track!
      .applyConstraints({
        advanced: [{ torch: !light } as MediaTrackConstraintSet],
      })
      .then(
        () => setLight(!light),
        () => toast.error('Lampu kamera tidak bisa dinyalakan.'),
      );
  const changeZoom = (next: number) => {
    setZoom(next);
    void track!
      .applyConstraints({
        advanced: [{ zoom: next } as unknown as MediaTrackConstraintSet],
      })
      .catch(() => {});
  };
  const fromImage = async (file: File) => {
    const code = await readCodeImage(file, kind).catch(() => null);
    if (code) accept(code);
    else
      toast.error(
        'Tidak ada kode pada gambar itu. Pilih gambar yang lebih jelas.',
      );
  };

  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pindai dengan kamera</DialogTitle>
          <DialogDescription>{PROMPT[kind]}.</DialogDescription>
        </DialogHeader>
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl bg-black max-sm:aspect-square">
          <video
            ref={video}
            autoPlay
            playsInline
            muted
            className={cn(
              'absolute inset-0 size-full object-cover',
              side === 'user' && '-scale-x-100',
            )}
          />
          {error ? (
            <div
              role="alert"
              className="relative grid size-full place-items-center bg-slate-950 p-6 text-center text-sm text-white"
            >
              <div>
                <CameraOff
                  aria-hidden="true"
                  className="mx-auto mb-3 size-9 opacity-70"
                />
                <p className="text-balance">{error}</p>
                <Button
                  variant="secondary"
                  className="mt-4 h-11"
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  <RotateCw />
                  Coba lagi
                </Button>
              </div>
            </div>
          ) : track ? (
            <ScanFrame square={kind === 'qr'} />
          ) : (
            <Loader2 className="relative size-8 animate-spin text-white" />
          )}
        </div>
        {!error && skills.zoom && skills.zoom.max > skills.zoom.min && (
          <div className="flex items-center gap-3">
            <ZoomIn
              aria-hidden="true"
              className="size-5 shrink-0 text-muted-foreground"
            />
            <Slider
              aria-label="Perbesar"
              min={skills.zoom.min}
              max={Math.min(skills.zoom.max, 6)}
              step={skills.zoom.step || 0.1}
              value={[Math.max(zoom, skills.zoom.min)]}
              onValueChange={([next]) => changeZoom(next)}
            />
          </div>
        )}
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          <FileButton
            label="Dari gambar"
            icon={<ImageUp />}
            className="min-w-0 px-3"
            onPick={(file) => void fromImage(file)}
          />
          {skills.torch && (
            <Button
              variant={light ? 'default' : 'outline'}
              className="h-12 min-w-0 px-3"
              aria-pressed={light}
              onClick={toggleLight}
            >
              <Flashlight />
              Lampu
            </Button>
          )}
          {cameras > 1 && (
            <Button
              variant="outline"
              className="h-12 min-w-0 px-3"
              onClick={() =>
                setSide((s) => (s === 'user' ? 'environment' : 'user'))
              }
            >
              <SwitchCamera />
              Ganti
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Bidang bidik: sekelilingnya gelap, sudutnya terang, dan garis bergerak menandakan kamera sedang membaca. */
function ScanFrame({ square }: { square: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative rounded-3xl shadow-[0_0_0_999px_rgb(2_10_26/0.5)]',
        square ? 'aspect-square w-3/5' : 'h-1/2 w-4/5',
      )}
    >
      {[
        'left-0 top-0 rounded-tl-3xl border-l-4 border-t-4',
        'right-0 top-0 rounded-tr-3xl border-r-4 border-t-4',
        'bottom-0 left-0 rounded-bl-3xl border-b-4 border-l-4',
        'bottom-0 right-0 rounded-br-3xl border-b-4 border-r-4',
      ].map((edge) => (
        <span
          key={edge}
          className={cn('absolute size-10 border-white', edge)}
        />
      ))}
      <span className="absolute inset-x-4 h-0.5 animate-scan rounded-full bg-gradient-to-r from-transparent via-primary to-transparent" />
    </div>
  );
}
