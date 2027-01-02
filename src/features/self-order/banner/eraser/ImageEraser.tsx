import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Brush,
  Crop,
  Eraser,
  Hand,
  ImageOff,
  Redo2,
  RotateCcw,
  Undo2,
  Wand2,
  WandSparkles,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/surface';
import { cn } from '@/lib/utils';
import { Range } from '../editor/controls';
import CropFrame from './CropFrame';
import type { Box } from './pixels';
import { useEraser, type Dot } from './use-eraser';

type Tool =
  'otomatis' | 'tongkat' | 'hapus' | 'kembalikan' | 'potong' | 'geser';
const TOOLS: { id: Tool; label: string; icon: LucideIcon; note: string }[] = [
  {
    id: 'otomatis',
    label: 'Otomatis',
    icon: WandSparkles,
    note: 'Untuk foto dengan latar polos.',
  },
  {
    id: 'tongkat',
    label: 'Ketuk',
    icon: Wand2,
    note: 'Ketuk warna latar yang ingin dihapus.',
  },
  {
    id: 'hapus',
    label: 'Hapus',
    icon: Eraser,
    note: 'Usap bagian yang ingin dihapus.',
  },
  {
    id: 'kembalikan',
    label: 'Kembalikan',
    icon: Brush,
    note: 'Usap bagian yang terlanjur terhapus.',
  },
  { id: 'potong', label: 'Potong', icon: Crop, note: 'Tarik sudut kotaknya.' },
  {
    id: 'geser',
    label: 'Geser',
    icon: Hand,
    note: 'Geser foto saat diperbesar.',
  },
];
const ZOOM = { min: 1, max: 6 };
/** Kotak-kotak tanda bagian transparan. */
const CHECKS =
  'repeating-conic-gradient(rgb(148 163 184 / 0.35) 0 25%, transparent 0 50%) 0 0 / 20px 20px';
const FULL =
  'inset-0 !m-0 h-[100dvh] max-h-none w-full !max-w-none rounded-none border-0 max-sm:inset-0 max-sm:max-h-none max-sm:w-full max-sm:rounded-none sm:inset-0 sm:h-[100dvh] sm:max-h-none sm:w-full sm:rounded-none flex flex-col gap-0 overflow-hidden p-0 pl-[--sal] pr-[--sar]';

/** Penghapus latar foto: otomatis, per warna, dan kuas. Hasilnya PNG transparan yang sudah dipangkas. */
export default function ImageEraser({
  url,
  onClose,
  onSave,
}: {
  url: string;
  onClose: () => void;
  onSave: (url: string) => void;
}) {
  const eraser = useEraser(url);
  const { size, canvas } = eraser;
  const [tool, setTool] = useState<Tool>('otomatis');
  const [tolerance, setTolerance] = useState(14);
  const [brush, setBrush] = useState(8);
  const [soft, setSoft] = useState<'tegas' | 'lembut'>('lembut');
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const [box, setBox] = useState<Box | null>(null);
  const [pointer, setPointer] = useState<Dot | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const last = useRef<Dot | null>(null);
  const grab = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const scale = fit * zoom;
  const painting = tool === 'hapus' || tool === 'kembalikan';
  // Ukuran kuas mengikuti sisi terpanjang, jadi terasa sama untuk foto kecil dan besar.
  const brushPixels = Math.max(
    2,
    (Math.max(size.width, size.height) * brush) / 100,
  );

  useEffect(() => {
    const element = area.current;
    if (!element || !size.width) return;
    const measure = () =>
      setFit(
        Math.min(
          (element.clientWidth - 48) / size.width,
          (element.clientHeight - 48) / size.height,
        ),
      );
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [size]);
  useEffect(() => {
    setBox(tool === 'potong' && size.width ? { x: 0, y: 0, ...size } : null);
  }, [tool, size]);

  const dotOf = (event: PointerEvent): Dot => {
    const frame = canvas.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - frame.left) / frame.width) * size.width,
      y: ((event.clientY - frame.top) / frame.height) * size.height,
    };
  };
  const draw = (from: Dot, to: Dot) =>
    eraser.stroke(from, to, {
      size: brushPixels,
      soft: soft === 'lembut',
      restore: tool === 'kembalikan',
    });
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!eraser.ready || tool === 'potong' || tool === 'otomatis') return;
    if (tool === 'geser') {
      grab.current = {
        x: event.clientX,
        y: event.clientY,
        left: area.current!.scrollLeft,
        top: area.current!.scrollTop,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const dot = dotOf(event);
    if (tool === 'tongkat') {
      if (!eraser.wand(dot, tolerance)) toast.info('Bagian itu sudah kosong.');
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = dot;
    draw(dot, dot);
  };
  const move = (event: PointerEvent) => {
    if (grab.current) {
      area.current!.scrollTo(
        grab.current.left - (event.clientX - grab.current.x),
        grab.current.top - (event.clientY - grab.current.y),
      );
      return;
    }
    if (!painting || !eraser.ready) return;
    const dot = dotOf(event);
    setPointer(dot);
    if (last.current) {
      draw(last.current, dot);
      last.current = dot;
    }
  };
  const up = () => {
    grab.current = null;
    if (last.current) {
      last.current = null;
      eraser.save();
    }
  };

  const finish = () => {
    const result = eraser.result();
    if (result) onSave(result);
    else toast.error('Seluruh foto sudah terhapus. Urungkan dulu.');
  };
  const icon = 'size-11 shrink-0';
  const active = TOOLS.find((item) => item.id === tool)!;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        hideClose
        handle={false}
        className={FULL}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <header className="flex shrink-0 items-center gap-1 border-b bg-card px-2 pb-2 pt-[calc(0.5rem+var(--sat))] sm:px-4">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Tutup tanpa menyimpan"
            onClick={onClose}
          >
            <X />
          </Button>
          <DialogTitle className="min-w-0 flex-1 truncate px-1 text-base sm:text-lg">
            Hapus latar
          </DialogTitle>
          <DialogDescription className="sr-only">
            Hapus latar foto lalu simpan sebagai gambar transparan.
          </DialogDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Urungkan"
            disabled={!eraser.canUndo}
            onClick={eraser.undo}
          >
            <Undo2 />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Ulangi"
            disabled={!eraser.canRedo}
            onClick={eraser.redo}
          >
            <Redo2 />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(icon, 'max-sm:hidden')}
            aria-label="Mulai dari awal"
            disabled={!eraser.canUndo}
            onClick={eraser.reset}
          >
            <RotateCcw />
          </Button>
          <Button
            type="button"
            className="ml-1 h-11 px-5"
            disabled={!eraser.ready}
            onClick={finish}
          >
            Simpan
          </Button>
        </header>

        <div className="relative min-h-0 flex-1">
          <div
            ref={area}
            className="absolute inset-0 overflow-auto bg-muted"
            style={{ touchAction: tool === 'otomatis' ? 'auto' : 'none' }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={() => setPointer(null)}
          >
            {eraser.failed ? (
              <EmptyState
                icon={ImageOff}
                title="Foto tidak bisa dibuka"
                note="Periksa internet, lalu coba lagi."
                className="h-full"
              />
            ) : (
              <div className="grid min-h-full w-max min-w-full place-items-center p-6">
                <div
                  className="relative bg-white dark:bg-slate-900"
                  style={{
                    width: size.width * scale,
                    height: size.height * scale,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{ background: CHECKS }}
                  />
                  <canvas
                    ref={canvas}
                    className={cn(
                      'absolute inset-0 size-full',
                      tool === 'tongkat' && 'cursor-crosshair',
                      tool === 'geser' && 'cursor-grab',
                      painting && 'cursor-none',
                    )}
                  />
                  {painting && pointer && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgb(15_23_42)]"
                      style={{
                        left: pointer.x * scale,
                        top: pointer.y * scale,
                        width: brushPixels * scale,
                        height: brushPixels * scale,
                      }}
                    />
                  )}
                  {box && (
                    <CropFrame
                      box={box}
                      size={size}
                      scale={scale}
                      onChange={setBox}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="absolute bottom-3 right-3 flex items-center rounded-xl border bg-card shadow-sm">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={icon}
              aria-label="Perkecil"
              disabled={zoom <= ZOOM.min}
              onClick={() => setZoom(Math.max(ZOOM.min, zoom / 1.5))}
            >
              <ZoomOut />
            </Button>
            <span className="w-12 text-center text-sm tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={icon}
              aria-label="Perbesar"
              disabled={zoom >= ZOOM.max}
              onClick={() => setZoom(Math.min(ZOOM.max, zoom * 1.5))}
            >
              <ZoomIn />
            </Button>
          </div>
        </div>

        <footer className="shrink-0 border-t bg-card pb-[calc(0.5rem+var(--sab))]">
          <div className="mx-auto flex min-h-[5.25rem] max-w-2xl items-center gap-4 px-4 py-3">
            {(tool === 'otomatis' || tool === 'tongkat') && (
              <>
                <div className="min-w-0 flex-1">
                  <Range
                    label="Jangkauan warna"
                    value={tolerance}
                    min={1}
                    max={60}
                    reset={14}
                    onChange={setTolerance}
                  />
                </div>
                {tool === 'otomatis' && (
                  <Button
                    type="button"
                    className="h-12 shrink-0"
                    disabled={!eraser.ready}
                    onClick={() => {
                      if (!eraser.auto(tolerance))
                        toast.info('Tidak ada latar lagi di tepi foto.');
                    }}
                  >
                    <WandSparkles />
                    Hapus latar
                  </Button>
                )}
              </>
            )}
            {painting && (
              <>
                <div className="min-w-0 flex-1">
                  <Range
                    label="Ukuran kuas"
                    value={brush}
                    min={1}
                    max={30}
                    reset={8}
                    onChange={setBrush}
                  />
                </div>
                <Segmented
                  label="Tepi kuas"
                  value={soft}
                  onChange={setSoft}
                  options={[
                    { value: 'lembut', label: 'Lembut' },
                    { value: 'tegas', label: 'Tegas' },
                  ]}
                />
              </>
            )}
            {(tool === 'potong' || tool === 'geser') && (
              <p className="flex-1 text-sm text-muted-foreground">
                {active.note}
              </p>
            )}
            {tool === 'potong' && box && (
              <Button
                type="button"
                className="h-12 shrink-0"
                disabled={
                  box.width === size.width && box.height === size.height
                }
                onClick={() => eraser.crop(box)}
              >
                <Crop />
                Potong
              </Button>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label="Alat"
            className="mx-auto grid max-w-2xl grid-cols-6 gap-1 px-2"
          >
            {TOOLS.map(({ id, label, icon: Icon, note }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={tool === id}
                title={note}
                onClick={() => {
                  setTool(id);
                  setPointer(null);
                }}
                className={cn(
                  'flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium',
                  tool === id
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent',
                )}
              >
                <Icon className="size-5" />
                <span className="max-w-full truncate">{label}</span>
              </button>
            ))}
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
