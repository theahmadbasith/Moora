import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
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
import { Slider } from '@/components/ui/slider';
import { compressImage } from '@/lib/image-utils';

interface Props {
  open: boolean;
  file: File | null;
  onOpenChange: (open: boolean) => void;
  onCropped: (dataUrl: string) => void;
  /** Lebar dibagi tinggi hasil potongan. */
  aspectRatio?: number;
  disableCompression?: boolean;
}

interface Size {
  width: number;
  height: number;
}
interface Point {
  x: number;
  y: number;
}

const MAX_ZOOM = 5;
const OUTPUT_WIDTH = { wide: 1600, square: 1000 };

/** Gambar tidak boleh digeser sampai meninggalkan tepi kosong di dalam bingkai. */
function keepInside(offset: Point, image: Size, frame: Size): Point {
  const limit = (wanted: number, drawn: number, visible: number) => {
    const room = Math.max(0, (drawn - visible) / 2);
    return Math.min(room, Math.max(-room, wanted));
  };
  return {
    x: limit(offset.x, image.width, frame.width),
    y: limit(offset.y, image.height, frame.height),
  };
}

/** Potong foto: geser dengan satu jari, perbesar dengan dua jari, roda tetikus, atau penggeser. */
export default function PhotoCropModal({
  open,
  file,
  onOpenChange,
  onCropped,
  aspectRatio = 1,
  disableCompression,
}: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const [source, setSource] = useState('');
  const [natural, setNatural] = useState<Size | null>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSource(url);
    setNatural(null);
    setZoom(1);
    setTurn(0);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const el = frame.current;
    if (!open || !el) return;
    const measure = () =>
      setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, source]);

  const sideways = turn % 180 !== 0;
  const upright: Size | null =
    natural &&
    (sideways ? { width: natural.height, height: natural.width } : natural);
  // Skala awal menutup bingkai sampai penuh.
  const scale =
    upright && box.width
      ? Math.max(box.width / upright.width, box.height / upright.height) * zoom
      : 0;
  const drawn: Size = {
    width: (upright?.width ?? 0) * scale,
    height: (upright?.height ?? 0) * scale,
  };
  const at = keepInside(offset, drawn, box);

  const changeZoom = (next: number) => {
    const value = Math.min(MAX_ZOOM, Math.max(1, next));
    setOffset({ x: (at.x * value) / zoom, y: (at.y * value) / zoom });
    setZoom(value);
  };
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const before = fingers.current.get(event.pointerId);
    if (!before) return;
    const gap = spread();
    fingers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (fingers.current.size === 2 && gap) changeZoom((zoom * spread()) / gap);
    else if (fingers.current.size === 1)
      setOffset({
        x: at.x + event.clientX - before.x,
        y: at.y + event.clientY - before.y,
      });
  };
  const release = (event: React.PointerEvent) => {
    fingers.current.delete(event.pointerId);
  };

  const finish = async () => {
    if (!picture.current || !natural || !scale) return;
    setBusy(true);
    try {
      const width = aspectRatio > 1 ? OUTPUT_WIDTH.wide : OUTPUT_WIDTH.square;
      const ratio = width / box.width;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round(width / aspectRatio);
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.translate(
        canvas.width / 2 + at.x * ratio,
        canvas.height / 2 + at.y * ratio,
      );
      context.rotate((turn * Math.PI) / 180);
      context.scale(scale * ratio, scale * ratio);
      context.drawImage(
        picture.current,
        -natural.width / 2,
        -natural.height / 2,
      );
      const result = canvas.toDataURL('image/jpeg', 0.92);
      onCropped(
        disableCompression
          ? result
          : await compressImage(
              await (await fetch(result)).blob(),
              aspectRatio > 1 ? 0.5 : 0.3,
            ),
      );
    } catch (e) {
      console.error('[foto]', e);
      toast.error('Foto gagal dipotong. Coba foto lain.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sesuaikan foto</DialogTitle>
          <DialogDescription>
            Geser untuk mengatur posisi. Cubit untuk memperbesar.
          </DialogDescription>
        </DialogHeader>
        <div className="grid place-items-center overflow-hidden rounded-2xl bg-slate-950 p-3">
          <div
            ref={frame}
            role="img"
            aria-label="Pratinjau potongan foto"
            className="relative max-h-[46dvh] w-full max-w-full cursor-grab touch-none select-none overflow-hidden rounded-lg bg-slate-900 active:cursor-grabbing"
            style={{ aspectRatio, maxWidth: `calc(46dvh * ${aspectRatio})` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={release}
            onPointerCancel={release}
            onWheel={(event) =>
              changeZoom(zoom * (event.deltaY < 0 ? 1.08 : 0.92))
            }
          >
            {source && (
              <img
                ref={picture}
                src={source}
                alt=""
                draggable={false}
                className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                style={
                  natural
                    ? {
                        width: natural.width,
                        height: natural.height,
                        transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px) rotate(${turn}deg) scale(${scale})`,
                      }
                    : { opacity: 0 }
                }
                onLoad={(event) =>
                  setNatural({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  })
                }
                onError={() => {
                  toast.error('Gambar tidak bisa dibuka.');
                  onOpenChange(false);
                }}
              />
            )}
            {/* Garis sepertiga membantu menaruh objek di titik yang enak dilihat. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 ring-2 ring-inset ring-white/80 [&>i]:border-[0.5px] [&>i]:border-white/25"
            >
              {Array.from({ length: 9 }, (_, index) => (
                <i key={index} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ZoomOut
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground"
          />
          <Slider
            aria-label="Perbesar foto"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={[zoom]}
            onValueChange={([next]) => changeZoom(next)}
          />
          <ZoomIn
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Putar ke kiri"
            onClick={() => setTurn((was) => (was + 270) % 360)}
          >
            <RotateCcw />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Putar ke kanan"
            onClick={() => setTurn((was) => (was + 90) % 360)}
          >
            <RotateCw />
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-12"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            className="h-12"
            disabled={busy || !natural}
            onClick={() => void finish()}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Check />}Pakai foto
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
