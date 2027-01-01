import { useEffect, useRef, useState } from 'react';
import { Flashlight, Loader2, SwitchCamera } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { hapticVibrate } from '@/lib/native';
import { hasNativeBridge, scanNative } from '@/lib/native-bridge';
import { frameReader, type CodeKind } from '@/lib/read-code';
import { cn } from '@/lib/utils';

interface Props { open: boolean; kind?: CodeKind; onClose: () => void; onScan: (code: string) => void }
const PROMPT = { barcode: 'Arahkan kamera ke barcode atau QR', qr: 'Arahkan kamera ke kode QR' };
const EVERY_MS = 120;

/** Android memakai kamera native. Windows dan browser memakai kamera web. */
export default function CodeScanner({ open, ...props }: Props) {
  if (!open) return null;
  return hasNativeBridge() ? <NativeScanner {...props} /> : <WebScanner {...props} />;
}
type Inner = Omit<Props, 'open'>;

function NativeScanner({ kind = 'barcode', onClose, onScan }: Inner) {
  const latest = useRef({ onClose, onScan });
  latest.current = { onClose, onScan };
  useEffect(() => {
    scanNative(PROMPT[kind], kind === 'qr')
      .then(code => { if (code) latest.current.onScan(code); }, e => { toast.error((e as Error).message); })
      .finally(() => latest.current.onClose());
  }, [kind]);
  return null;
}

function cameraError(e: unknown): string {
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError') return 'Izin kamera ditolak. Izinkan kamera di pengaturan aplikasi atau browser, lalu coba lagi.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Kamera tidak ditemukan di perangkat ini.';
  if (name === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain. Tutup dulu aplikasinya.';
  return 'Kamera tidak bisa dibuka.';
}

function WebScanner({ kind = 'barcode', onClose, onScan }: Inner) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef({ onClose, onScan });
  latest.current = { onClose, onScan };
  const [side, setSide] = useState<'environment' | 'user'>('environment');
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [light, setLight] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let stream: MediaStream | undefined;
    let close = () => {};
    setError(''); setLight(false); setTrack(null);
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: side }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const reader = await frameReader(kind);
      close = reader.close;
      if (!alive) return finish();
      const view = video.current!;
      view.srcObject = stream;
      await view.play();
      setTrack(stream.getVideoTracks()[0]);
      const look = async () => {
        const code = view.videoWidth ? await reader.read(view).catch(() => null) : null;
        if (!alive) return;
        if (!code) { timer = setTimeout(() => void look(), EVERY_MS); return; }
        alive = false;
        void new Audio('/beep.mp3').play().catch(() => {});
        void hapticVibrate(80);
        latest.current.onScan(code);
        latest.current.onClose();
      };
      void look();
    };
    const finish = () => { stream?.getTracks().forEach(t => t.stop()); close(); };
    start().catch(e => { finish(); if (alive) setError(cameraError(e)); });
    return () => { alive = false; clearTimeout(timer); finish(); };
  }, [side, kind, attempt]);

  const torch = !!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
  const toggleLight = () => void track!.applyConstraints({ advanced: [{ torch: !light } as MediaTrackConstraintSet] }).then(() => setLight(!light), () => toast.error('Lampu kamera tidak bisa dinyalakan.'));
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="text-left"><DialogTitle>Pindai dengan kamera</DialogTitle><DialogDescription>{PROMPT[kind]}.</DialogDescription></DialogHeader>
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-black">
          <video ref={video} playsInline muted className={cn('absolute inset-0 size-full object-cover', side === 'user' && '-scale-x-100')} />
          {error ? <div className="relative space-y-3 p-6 text-center text-sm text-white"><p>{error}</p><Button variant="secondary" className="h-11" onClick={() => setAttempt(n => n + 1)}>Coba lagi</Button></div>
            : track ? <div aria-hidden="true" className={cn('relative rounded-2xl border-4 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.45)]', kind === 'qr' ? 'aspect-square w-1/2' : 'h-2/5 w-4/5')} /> : <Loader2 className="relative size-8 animate-spin text-white" />}
        </div>
        <div className="flex gap-2">
          {torch && <Button variant="outline" className="h-12 flex-1" aria-pressed={light} onClick={toggleLight}><Flashlight />{light ? 'Matikan lampu' : 'Nyalakan lampu'}</Button>}
          <Button variant="outline" className="h-12 flex-1" onClick={() => setSide(s => (s === 'user' ? 'environment' : 'user'))}><SwitchCamera />Ganti kamera</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
