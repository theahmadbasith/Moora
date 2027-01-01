import { useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';
import { dragBox, type Box, type Handle } from './pixels';

const CORNERS: [Handle, string][] = [
  ['tl', '-left-5 -top-5 cursor-nwse-resize'],
  ['tr', '-right-5 -top-5 cursor-nesw-resize'],
  ['bl', '-bottom-5 -left-5 cursor-nesw-resize'],
  ['br', '-bottom-5 -right-5 cursor-nwse-resize'],
];
const EDGES: [Handle, string][] = [
  ['t', 'inset-x-6 -top-3 h-6 cursor-ns-resize'],
  ['b', 'inset-x-6 -bottom-3 h-6 cursor-ns-resize'],
  ['l', 'inset-y-6 -left-3 w-6 cursor-ew-resize'],
  ['r', 'inset-y-6 -right-3 w-6 cursor-ew-resize'],
];

interface Props {
  box: Box;
  size: { width: number; height: number };
  scale: number;
  onChange: (box: Box) => void;
}

/** Bingkai potong di atas gambar. Semua ukurannya dalam piksel gambar, `scale` mengubahnya ke piksel layar. */
export default function CropFrame({ box, size, scale, onChange }: Props) {
  const drag = useRef<{
    handle: Handle;
    x: number;
    y: number;
    box: Box;
  } | null>(null);
  const start = (handle: Handle) => (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { handle, x: event.clientX, y: event.clientY, box };
  };
  const move = (event: PointerEvent) => {
    const from = drag.current;
    if (from)
      onChange(
        dragBox(
          from.box,
          from.handle,
          (event.clientX - from.x) / scale,
          (event.clientY - from.y) / scale,
          size,
        ),
      );
  };
  const stop = () => {
    drag.current = null;
  };
  const events = (handle: Handle) => ({
    onPointerDown: start(handle),
    onPointerMove: move,
    onPointerUp: stop,
    onPointerCancel: stop,
  });

  return (
    <div className="absolute inset-0 touch-none overflow-hidden">
      <div
        {...events('move')}
        className="absolute cursor-move touch-none shadow-[0_0_0_9999px_rgb(2_6_23/0.6)] outline outline-2 outline-white"
        style={{
          left: box.x * scale,
          top: box.y * scale,
          width: box.width * scale,
          height: box.height * scale,
        }}
      >
        {[
          'left-1/3 inset-y-0 w-px',
          'left-2/3 inset-y-0 w-px',
          'top-1/3 inset-x-0 h-px',
          'top-2/3 inset-x-0 h-px',
        ].map((line) => (
          <span
            key={line}
            className={cn('pointer-events-none absolute bg-white/50', line)}
          />
        ))}
        {EDGES.map(([handle, place]) => (
          <span
            key={handle}
            {...events(handle)}
            className={cn('absolute touch-none', place)}
          />
        ))}
        {CORNERS.map(([handle, place]) => (
          <span
            key={handle}
            {...events(handle)}
            className={cn(
              'absolute grid size-10 touch-none place-items-center',
              place,
            )}
          >
            <span className="size-4 rounded-full border-2 border-primary bg-white" />
          </span>
        ))}
      </div>
    </div>
  );
}
