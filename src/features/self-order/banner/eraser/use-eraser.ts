import { useCallback, useEffect, useRef, useState } from 'react';
import {
  alphaOf,
  clearBackdrop,
  clearConnected,
  contentBox,
  softenEdge,
  type Box,
} from './pixels';

/** Foto banner tidak perlu lebih besar dari ini, dan kanvas besar membuat ponsel kehabisan memori. */
const MAX_SIDE = 1200;
const MAX_STEPS = 12;

interface Snapshot {
  now: ImageData;
  original: HTMLCanvasElement;
}
export interface Dot {
  x: number;
  y: number;
}
export interface Brush {
  size: number;
  soft: boolean;
  restore: boolean;
}

const canvasOf = (
  width: number,
  height: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
};
const cut = (source: CanvasImageSource, box: Box): HTMLCanvasElement => {
  const [canvas, context] = canvasOf(box.width, box.height);
  context.drawImage(source, -box.x, -box.y);
  return canvas;
};

/** Kanvas penghapus latar beserta riwayat urungnya. `original` disimpan supaya bagian yang terhapus bisa dikembalikan. */
export function useEraser(url: string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement | null>(null);
  const [steps, setSteps] = useState<Snapshot[]>([]);
  const [at, setAt] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const context = () =>
    canvas.current!.getContext('2d', { willReadFrequently: true })!;
  const pixels = () =>
    context().getImageData(0, 0, canvas.current!.width, canvas.current!.height);

  useEffect(() => {
    let live = true;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (!live || !canvas.current) return;
      const scale = Math.min(
        1,
        MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const [width, height] = [
        Math.round(image.naturalWidth * scale),
        Math.round(image.naturalHeight * scale),
      ];
      const [copy, copyContext] = canvasOf(width, height);
      copyContext.drawImage(image, 0, 0, width, height);
      original.current = copy;
      canvas.current.width = width;
      canvas.current.height = height;
      try {
        context().drawImage(copy, 0, 0);
        setSteps([{ now: pixels(), original: copy }]);
        setAt(0);
        setSize({ width, height });
      } catch {
        setFailed(true);
      }
    };
    image.onerror = () => {
      if (live) setFailed(true);
    };
    image.src = url;
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [url]);

  const save = useCallback(() => {
    const snapshot = { now: pixels(), original: original.current! };
    // Langkah pertama selalu disimpan supaya "mulai dari awal" kembali ke foto asli.
    setSteps((current) => [
      current[0],
      ...[...current.slice(1, at + 1), snapshot].slice(1 - MAX_STEPS),
    ]);
    setAt(Math.min(at + 1, MAX_STEPS - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [at]);

  const go = (to: number) => {
    const step = steps[to];
    if (!step || !canvas.current) return;
    canvas.current.width = step.now.width;
    canvas.current.height = step.now.height;
    context().putImageData(step.now, 0, 0);
    original.current = step.original;
    setSize({ width: step.now.width, height: step.now.height });
    setAt(to);
  };

  /** Menjalankan satu perubahan piksel dan mencatatnya bila memang ada yang berubah. */
  const change = (work: (image: ImageData) => number): boolean => {
    const image = pixels();
    const old = alphaOf(image);
    if (!work(image)) return false;
    softenEdge(image, old);
    context().putImageData(image, 0, 0);
    save();
    return true;
  };

  const crop = (box: Box) => {
    const whole = {
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
    if (whole.width === size.width && whole.height === size.height) return;
    const now = cut(canvas.current!, whole);
    original.current = cut(original.current!, whole);
    canvas.current!.width = whole.width;
    canvas.current!.height = whole.height;
    context().drawImage(now, 0, 0);
    setSize({ width: whole.width, height: whole.height });
    save();
  };

  /** Satu sapuan kuas dari `from` ke `to`. Riwayat dicatat saat jari diangkat lewat `save`. */
  const stroke = (from: Dot, to: Dot, brush: Brush) => {
    const [layer, pen] = canvasOf(size.width, size.height);
    pen.lineCap = 'round';
    pen.lineWidth = brush.size;
    if (brush.soft) pen.filter = `blur(${brush.size * 0.15}px)`;
    pen.beginPath();
    pen.moveTo(from.x, from.y);
    // Garis tanpa panjang tidak digambar, jadi satu ketukan digeser sedikit.
    pen.lineTo(to.x + (from.x === to.x && from.y === to.y ? 0.01 : 0), to.y);
    pen.stroke();
    const target = context();
    if (brush.restore) {
      pen.filter = 'none';
      pen.globalCompositeOperation = 'source-in';
      pen.drawImage(original.current!, 0, 0);
      target.drawImage(layer, 0, 0);
      return;
    }
    target.globalCompositeOperation = 'destination-out';
    target.drawImage(layer, 0, 0);
    target.globalCompositeOperation = 'source-over';
  };

  return {
    canvas,
    size,
    failed,
    ready: steps.length > 0,
    save,
    stroke,
    crop,
    canUndo: at > 0,
    canRedo: at < steps.length - 1,
    undo: () => go(at - 1),
    redo: () => go(at + 1),
    reset: () => go(0),
    auto: (tolerance: number) =>
      change((image) => clearBackdrop(image, tolerance)),
    wand: (dot: Dot, tolerance: number) =>
      change((image) =>
        clearConnected(image, Math.floor(dot.x), Math.floor(dot.y), tolerance),
      ),
    /** Membuang sisi kosong lalu mengembalikan gambarnya. `null` bila tidak ada yang tersisa. */
    result: (): string | null => {
      const box = contentBox(pixels());
      return box && cut(canvas.current!, box).toDataURL('image/png');
    },
  };
}
