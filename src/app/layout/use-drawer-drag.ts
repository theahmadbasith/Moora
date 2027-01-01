import { useRef, type PointerEvent, type RefObject } from 'react';

const CLOSE_AT = 70;

/** Laci menu mengikuti jari saat digeser ke kiri, lalu menutup bila cukup jauh. */
export function useDrawerDrag(
  panel: RefObject<HTMLElement>,
  enabled: boolean,
  onClose: () => void,
) {
  const start = useRef<{ x: number; y: number; moving: boolean } | null>(null);
  const shift = (px: number | null) => {
    if (!panel.current) return;
    panel.current.style.transform =
      px === null ? '' : `translateX(${Math.min(0, px)}px)`;
    panel.current.style.transition = px === null ? '' : 'none';
  };
  const end = (event: PointerEvent) => {
    const from = start.current;
    start.current = null;
    if (!from?.moving) return;
    shift(null);
    if (from.x - event.clientX > CLOSE_AT) onClose();
  };
  if (!enabled) return {};
  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.pointerType === 'touch')
        start.current = { x: event.clientX, y: event.clientY, moving: false };
    },
    onPointerMove: (event: PointerEvent) => {
      const from = start.current;
      if (!from) return;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      // Geser tegak berarti menggulir daftar menu.
      if (!from.moving && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        start.current = null;
        return;
      }
      if (dx < -10) from.moving = true;
      if (from.moving) shift(dx);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
