import {
  hasHeight,
  heightOf,
  type BannerDesign,
  type Layer,
} from '@/banner/model';
import { roughHeight } from '@/banner/read';

/** Semua hitungan memakai satuan persen lebar kanvas di kedua arah, jadi sudut dan jarak tidak gepeng. */
export interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotate: number;
}
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface Guide {
  axis: 'x' | 'y';
  at: number;
}
export interface Handle {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

/** Tinggi lapisan teks hanya diketahui setelah digambar, jadi kanvas mengirim hasil ukurnya. */
export type Heights = Record<string, number>;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
export function turn(x: number, y: number, degrees: number): [number, number] {
  const [cos, sin] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  return [x * cos - y * sin, x * sin + y * cos];
}
export const tidy = (value: number): number => Math.round(value * 100) / 100;

export function boxOf(
  layer: Layer,
  design: Pick<BannerDesign, 'ratio'>,
  heights: Heights = {},
): Box {
  const h = hasHeight(layer)
    ? layer.h
    : (heights[layer.id] ?? roughHeight(layer));
  return {
    cx: layer.x,
    cy: layer.y * heightOf(design.ratio),
    w: layer.w,
    h,
    rotate: layer.rotate,
  };
}

/** Kotak tegak yang memuat lapisan walau lapisannya diputar. */
export function areaOf(box: Box): Area {
  const [cos, sin] = [
    Math.abs(Math.cos(radians(box.rotate))),
    Math.abs(Math.sin(radians(box.rotate))),
  ];
  const [w, h] = [box.w * cos + box.h * sin, box.w * sin + box.h * cos];
  return {
    left: box.cx - w / 2,
    right: box.cx + w / 2,
    top: box.cy - h / 2,
    bottom: box.cy + h / 2,
  };
}
export function union(areas: Area[]): Area {
  return {
    left: Math.min(...areas.map((area) => area.left)),
    top: Math.min(...areas.map((area) => area.top)),
    right: Math.max(...areas.map((area) => area.right)),
    bottom: Math.max(...areas.map((area) => area.bottom)),
  };
}
export const touches = (a: Area, b: Area): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Jarak tepi aman, sekaligus garis bantu supaya isi banner sejajar. */
export const MARGIN = 4;

/** Menempelkan tepi atau tengah ke kanvas dan lapisan lain yang hampir sejajar. */
export function snapMove(
  area: Area,
  dx: number,
  dy: number,
  others: Area[],
  height: number,
  reach: number,
): { dx: number; dy: number; guides: Guide[] } {
  const guides: Guide[] = [];
  const along = (
    from: [number, number],
    delta: number,
    size: number,
    edges: [number, number][],
    axis: Guide['axis'],
  ): number => {
    const mine = [from[0], (from[0] + from[1]) / 2, from[1]].map(
      (value) => value + delta,
    );
    const lines = [
      0,
      MARGIN,
      size / 2,
      size - MARGIN,
      size,
      ...edges.flatMap(([a, b]) => [a, (a + b) / 2, b]),
    ];
    let best: { gap: number; line: number } | null = null;
    for (const line of lines)
      for (const point of mine) {
        const gap = line - point;
        if (
          Math.abs(gap) <= reach &&
          (!best || Math.abs(gap) < Math.abs(best.gap))
        )
          best = { gap, line };
      }
    if (!best) return delta;
    guides.push({ axis, at: best.line });
    return delta + best.gap;
  };
  return {
    dx: along(
      [area.left, area.right],
      dx,
      100,
      others.map((other) => [other.left, other.right]),
      'x',
    ),
    dy: along(
      [area.top, area.bottom],
      dy,
      height,
      others.map((other) => [other.top, other.bottom]),
      'y',
    ),
    guides,
  };
}

const SMALLEST = 1;
/**
 * Menarik pegangan. Sudut membesarkan dengan perbandingan tetap, tepi mengubah satu sisi.
 * Sisi yang berlawanan tidak bergerak walau lapisannya sedang diputar.
 */
export function resizeBox(
  box: Box,
  handle: Handle,
  dx: number,
  dy: number,
): Box & { scale: number } {
  const [localX, localY] = turn(dx, dy, -box.rotate);
  let w = Math.max(SMALLEST, box.w + handle.x * localX);
  let h = Math.max(SMALLEST, box.h + handle.y * localY);
  let scale = 1;
  if (handle.x && handle.y) {
    // Geseran diproyeksikan ke diagonal supaya ukurannya mengikuti jari dengan halus.
    const along =
      (handle.x * localX * box.w + handle.y * localY * box.h) /
      (box.w ** 2 + box.h ** 2);
    scale = Math.max(SMALLEST / Math.min(box.w, box.h), 1 + along, 0.05);
    [w, h] = [box.w * scale, box.h * scale];
  }
  const [shiftX, shiftY] = turn(
    (handle.x * (w - box.w)) / 2,
    (handle.y * (h - box.h)) / 2,
    box.rotate,
  );
  return { ...box, cx: box.cx + shiftX, cy: box.cy + shiftY, w, h, scale };
}

/** Sudut putar dari titik tengah ke jari. Menempel di kelipatan 15 derajat bila hampir pas. */
export function angleTo(box: Box, x: number, y: number): number {
  const raw = (Math.atan2(y - box.cy, x - box.cx) * 180) / Math.PI - 90;
  const angle = ((raw + 540) % 360) - 180;
  const step = Math.round(angle / 15) * 15;
  return Math.abs(angle - step) < 3
    ? step === -180
      ? 180
      : step
    : Math.round(angle);
}

/** Membesarkan satu lapisan beserta ukuran huruf dan jaraknya. */
export function scaleLayer<T extends Layer>(layer: T, factor: number): T {
  const sizes: Partial<Record<string, number>> = { w: layer.w * factor };
  if (hasHeight(layer)) sizes.h = layer.h * factor;
  if (layer.kind === 'teks') sizes.size = layer.size * factor;
  if (layer.kind === 'tombol')
    Object.assign(sizes, {
      size: layer.size * factor,
      padX: layer.padX * factor,
      padY: layer.padY * factor,
      radius: layer.radius * factor,
    });
  return {
    ...layer,
    ...Object.fromEntries(
      Object.entries(sizes).map(([key, value]) => [key, tidy(value!)]),
    ),
  };
}
