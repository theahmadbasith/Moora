import { useRef, useState, type PointerEvent } from 'react';

interface Drag {
  from: number;
  over: number;
  x: number;
  y: number;
}

/** Mengubah urutan dengan menggeser pegangan. Tombol naik dan turun tetap ada untuk papan ketik dan pembaca layar. */
export function useDragOrder(move: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<{ x: number; y: number; boxes: DOMRect[] }>();
  const moveTo = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const over = s.boxes.findIndex(
      (b) =>
        e.clientX >= b.left &&
        e.clientX <= b.right &&
        e.clientY >= b.top &&
        e.clientY <= b.bottom,
    );
    setDrag(
      (d) =>
        d && {
          ...d,
          over: over < 0 ? d.from : over,
          x: e.clientX - s.x,
          y: e.clientY - s.y,
        },
    );
  };
  const stop = () => {
    start.current = undefined;
    setDrag(null);
  };
  return {
    item: (i: number) => ({
      'data-urut': i,
      'data-tujuan':
        drag && drag.over === i && drag.from !== i ? true : undefined,
      style:
        drag?.from === i
          ? {
              transform: `translate(${drag.x}px, ${drag.y}px)`,
              position: 'relative' as const,
              zIndex: 10,
              opacity: 0.85,
              boxShadow: '0 12px 28px rgb(0 0 0 / .25)',
            }
          : undefined,
    }),
    handle: (i: number) => ({
      'aria-hidden': true,
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const list = e.currentTarget.closest('[data-urut]')!.parentElement!;
        start.current = {
          x: e.clientX,
          y: e.clientY,
          boxes: [...list.querySelectorAll(':scope > [data-urut]')].map((el) =>
            el.getBoundingClientRect(),
          ),
        };
        setDrag({ from: i, over: i, x: 0, y: 0 });
      },
      onPointerMove: moveTo,
      onPointerUp: () => {
        if (drag && drag.over !== drag.from) move(drag.from, drag.over);
        stop();
      },
      onPointerCancel: stop,
    }),
  };
}
export const HANDLE =
  'grid h-11 w-9 shrink-0 cursor-grab touch-none select-none place-items-center text-muted-foreground active:cursor-grabbing';
export const TARGET =
  'data-[tujuan]:bg-primary/10 data-[tujuan]:outline data-[tujuan]:outline-2 data-[tujuan]:-outline-offset-2 data-[tujuan]:outline-primary';
