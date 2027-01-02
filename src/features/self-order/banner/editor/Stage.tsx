import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Lock, RotateCw } from 'lucide-react';
import { Canvas, layerStyle } from '@/banner/BannerView';
import LayerBody, { inkStyle, textStyle } from '@/banner/LayerBody';
import {
  hasHeight,
  heightOf,
  type Layer,
  type TextLayer,
} from '@/banner/model';
import { cleanHtml } from '@/banner/text';
import { cn } from '@/lib/utils';
import {
  angleTo,
  areaOf,
  boxOf,
  resizeBox,
  scaleLayer,
  snapMove,
  tidy,
  touches,
  union,
  type Area,
  type Box,
  type Guide,
  type Handle,
} from './geometry';
import { editLayers, withGroup } from './ops';
import type { Editor } from './use-editor';

const CORNERS: Handle[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const SIDES: Handle[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
/** Ketukan lebih pendek dari ini memilih, bukan menggeser. */
const TAP = 4;

/** Mengikuti gerakan jari sampai dilepas, termasuk bila jarinya keluar kanvas. */
function follow(
  move: (event: PointerEvent) => void,
  end: (event: PointerEvent) => void,
) {
  const stop = (event: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
    end(event);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}

/** Tulisan yang sedang diketik langsung di kanvas. */
function LiveText({
  layer,
  onChange,
  onDone,
}: {
  layer: TextLayer;
  onChange: (html: string) => void;
  onDone: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current!;
    el.innerHTML = cleanHtml(layer.html);
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, []);
  return (
    <div style={textStyle(layer)}>
      <span
        ref={box}
        role="textbox"
        aria-label="Tulisan di kanvas"
        contentEditable
        suppressContentEditableWarning
        className="inline-block min-w-[1ch] cursor-text select-text outline-none"
        style={{ ...inkStyle(layer), caretColor: '#0ea5e9' }}
        onPointerDown={(event) => event.stopPropagation()}
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        onBlur={onDone}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand(
            'insertText',
            false,
            event.clipboardData.getData('text/plain'),
          );
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
    </div>
  );
}

const Body = memo(LayerBody);

export default function Stage({
  editor,
  width,
  grid,
}: {
  editor: Editor;
  /** Lebar kanvas dalam piksel setelah diperbesar. */ width: number;
  grid: boolean;
}) {
  const { design, set, ids, layers: chosen, heights } = editor;
  const canvas = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const [guides, setGuides] = useState<Guide[]>([]);
  const [lasso, setLasso] = useState<Area | null>(null);
  const [note, setNote] = useState('');
  const [, redraw] = useState(0);
  const height = heightOf(design.ratio) * 100;
  const unit = width / 100;

  // Tinggi teks dan tombol mengikuti isinya, jadi diukur setelah digambar.
  useLayoutEffect(() => {
    let changed = false;
    for (const layer of design.layers) {
      if (hasHeight(layer)) continue;
      const node = nodes.current.get(layer.id);
      const measured = node ? tidy(node.offsetHeight / unit) : 0;
      if (
        measured &&
        Math.abs((heights.current[layer.id] ?? 0) - measured) > 0.05
      ) {
        heights.current[layer.id] = measured;
        changed = true;
      }
    }
    if (changed) redraw((count) => count + 1);
  }, [design, unit, heights]);
  useEffect(() => {
    // Font yang baru selesai diunduh mengubah tinggi tulisan.
    const again = () => {
      heights.current = {};
      redraw((count) => count + 1);
    };
    document.fonts?.addEventListener('loadingdone', again);
    return () => document.fonts?.removeEventListener('loadingdone', again);
  }, [heights]);

  const spot = (event: {
    clientX: number;
    clientY: number;
  }): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    return [
      (event.clientX - box.left) / unit,
      (event.clientY - box.top) / unit,
    ];
  };
  const moveAll = (
    list: string[],
    dx: number,
    dy: number,
    start: Map<string, Layer>,
    tag: string,
  ) =>
    set(
      (current) =>
        editLayers(current, list, (layer) => {
          const from = start.get(layer.id);
          return from
            ? {
                ...layer,
                x: tidy(from.x + dx),
                y: tidy(from.y + (dy / height) * 100),
              }
            : layer;
        }),
      tag,
    );

  const onLayerDown = (event: ReactPointerEvent, layer: Layer) => {
    if (event.button || editor.editing === layer.id) return;
    event.stopPropagation();
    const more = event.shiftKey || event.ctrlKey || event.metaKey;
    const already = ids.includes(layer.id);
    if (!already || more) editor.pick(layer.id, more);
    if (more) return;
    const moving = (already ? ids : withGroup(design, [layer.id])).filter(
      (id) => !design.layers.find((item) => item.id === id)?.locked,
    );
    if (!moving.length) return;
    const start = new Map(
      design.layers
        .filter((item) => moving.includes(item.id))
        .map((item) => [item.id, item]),
    );
    const area = union(
      [...start.values()].map((item) =>
        areaOf(boxOf(item, design, heights.current)),
      ),
    );
    const others = design.layers
      .filter((item) => !moving.includes(item.id) && !item.hidden)
      .map((item) => areaOf(boxOf(item, design, heights.current)));
    const tag = `geser-${crypto.randomUUID()}`;
    const from = { x: event.clientX, y: event.clientY };
    let dragged = false;
    follow(
      (moved) => {
        const [px, py] = [moved.clientX - from.x, moved.clientY - from.y];
        if (!dragged && Math.hypot(px, py) < TAP) return;
        dragged = true;
        // Alt melepas tempelan untuk penempatan bebas.
        const step = moved.altKey
          ? { dx: px / unit, dy: py / unit, guides: [] }
          : snapMove(area, px / unit, py / unit, others, height, 6 / unit);
        setGuides(step.guides);
        moveAll(moving, step.dx, step.dy, start, tag);
      },
      () => {
        setGuides([]);
        // Mengetuk satu anggota kelompok yang sudah terpilih memilih anggota itu saja.
        if (!dragged && already && ids.length > 1 && !layer.group)
          editor.select([layer.id]);
      },
    );
  };

  const onHandle = (event: ReactPointerEvent, handle: Handle, box: Box) => {
    event.stopPropagation();
    event.preventDefault();
    const start = new Map(chosen.map((layer) => [layer.id, layer]));
    const [x, y] = spot(event);
    const tag = `ukuran-${crypto.randomUUID()}`;
    follow(
      (moved) => {
        const [nowX, nowY] = spot(moved);
        const next = resizeBox(box, handle, nowX - x, nowY - y);
        setNote(`${Math.round(next.w)} x ${Math.round(next.h)}`);
        set(
          (current) =>
            editLayers(current, ids, (layer) => {
              const from = start.get(layer.id)!;
              if (chosen.length === 1) {
                const at = {
                  x: tidy(next.cx),
                  y: tidy((next.cy / height) * 100),
                };
                if (handle.x && handle.y)
                  return { ...scaleLayer(from, next.scale), ...at };
                return {
                  ...from,
                  ...at,
                  ...(handle.x ? { w: tidy(next.w) } : {}),
                  ...(handle.y && hasHeight(from) ? { h: tidy(next.h) } : {}),
                } as Layer;
              }
              // Beberapa lapisan dibesarkan dari sudut yang berlawanan.
              const [anchorX, anchorY] = [
                box.cx - (handle.x * box.w) / 2,
                box.cy - (handle.y * box.h) / 2,
              ];
              const fromY = (from.y / 100) * height;
              return {
                ...scaleLayer(from, next.scale),
                x: tidy(anchorX + (from.x - anchorX) * next.scale),
                y: tidy(
                  ((anchorY + (fromY - anchorY) * next.scale) / height) * 100,
                ),
              };
            }),
          tag,
        );
      },
      () => setNote(''),
    );
  };

  const onTurn = (event: ReactPointerEvent, box: Box) => {
    event.stopPropagation();
    event.preventDefault();
    const tag = `putar-${crypto.randomUUID()}`;
    follow(
      (moved) => {
        const rotate = angleTo(box, ...spot(moved));
        setNote(`${rotate}°`);
        editor.editAll({ rotate }, tag);
      },
      () => setNote(''),
    );
  };

  const onEmptyDown = (event: ReactPointerEvent) => {
    if (event.button) return;
    const [x, y] = spot(event);
    let area: Area | null = null;
    follow(
      (moved) => {
        const [nowX, nowY] = spot(moved);
        if (!area && Math.hypot(nowX - x, nowY - y) * unit < TAP) return;
        area = {
          left: Math.min(x, nowX),
          right: Math.max(x, nowX),
          top: Math.min(y, nowY),
          bottom: Math.max(y, nowY),
        };
        setLasso(area);
      },
      () => {
        setLasso(null);
        const inside = area
          ? design.layers
              .filter(
                (layer) =>
                  !layer.hidden &&
                  !layer.locked &&
                  touches(area!, areaOf(boxOf(layer, design, heights.current))),
              )
              .map((layer) => layer.id)
          : [];
        editor.select(withGroup(design, inside));
      },
    );
  };

  const visible = chosen.filter((layer) => !layer.hidden);
  const single = visible.length === 1 ? visible[0] : null;
  const frame: Box | null = single
    ? boxOf(single, design, heights.current)
    : visible.length
      ? (() => {
          const area = union(
            visible.map((layer) =>
              areaOf(boxOf(layer, design, heights.current)),
            ),
          );
          return {
            cx: (area.left + area.right) / 2,
            cy: (area.top + area.bottom) / 2,
            w: area.right - area.left,
            h: area.bottom - area.top,
            rotate: 0,
          };
        })()
      : null;
  const locked = visible.some((layer) => layer.locked);
  const sides = !single
    ? []
    : hasHeight(single)
      ? SIDES
      : single.kind === 'ikon'
        ? []
        : SIDES.filter((side) => side.x);

  return (
    <div
      ref={canvas}
      className="relative shadow-xl"
      style={{ width, height: unit * height }}
    >
      <Canvas
        design={design}
        onPointerDown={onEmptyDown}
        className="touch-none"
      >
        {grid && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 border-[1px] border-dashed border-sky-400/70 bg-[linear-gradient(to_right,rgb(56_189_248/0.35)_1px,transparent_1px),linear-gradient(to_bottom,rgb(56_189_248/0.35)_1px,transparent_1px)]"
            style={{ backgroundSize: `${unit * 10}px ${unit * 10}px` }}
          />
        )}
        {design.layers.map(
          (layer) =>
            !layer.hidden && (
              <div
                key={layer.id}
                ref={(node) => {
                  if (node) nodes.current.set(layer.id, node);
                  else nodes.current.delete(layer.id);
                }}
                data-layer={layer.id}
                data-kind={layer.kind}
                className={cn(
                  'absolute touch-none',
                  layer.locked ? 'cursor-default' : 'cursor-move',
                  ids.length === 0 &&
                    'hover:outline hover:outline-2 hover:outline-sky-400',
                )}
                style={layerStyle(layer)}
                onPointerDown={(event) => onLayerDown(event, layer)}
                onDoubleClick={() => {
                  if (layer.kind === 'teks' && !layer.locked) {
                    editor.select([layer.id]);
                    editor.setEditing(layer.id);
                  }
                }}
              >
                {editor.editing === layer.id && layer.kind === 'teks' ? (
                  <LiveText
                    layer={layer}
                    onChange={(html) => editor.edit('teks', { html }, 'ketik')}
                    onDone={() => editor.setEditing(null)}
                  />
                ) : (
                  <Body layer={layer} />
                )}
              </div>
            ),
        )}
      </Canvas>

      {/* Bingkai pilihan berada di luar kanvas supaya pegangannya tetap terlihat di tepi. */}
      <div className="pointer-events-none absolute inset-0">
        {guides.map((guide, index) => (
          <span
            key={index}
            className="absolute bg-fuchsia-500"
            style={
              guide.axis === 'x'
                ? { left: guide.at * unit, top: 0, bottom: 0, width: 1 }
                : { top: guide.at * unit, left: 0, right: 0, height: 1 }
            }
          />
        ))}
        {lasso && (
          <span
            className="absolute border border-sky-500 bg-sky-400/15"
            style={{
              left: lasso.left * unit,
              top: lasso.top * unit,
              width: (lasso.right - lasso.left) * unit,
              height: (lasso.bottom - lasso.top) * unit,
            }}
          />
        )}
        {!single &&
          visible.map((layer) => {
            const box = boxOf(layer, design, heights.current);
            return (
              <span
                key={layer.id}
                className="absolute border border-sky-400"
                style={{
                  left: (box.cx - box.w / 2) * unit,
                  top: (box.cy - box.h / 2) * unit,
                  width: box.w * unit,
                  height: box.h * unit,
                  transform: `rotate(${box.rotate}deg)`,
                }}
              />
            );
          })}
        {frame && (
          <div
            data-frame
            className="absolute"
            style={{
              left: (frame.cx - frame.w / 2) * unit,
              top: (frame.cy - frame.h / 2) * unit,
              width: frame.w * unit,
              height: frame.h * unit,
              transform: `rotate(${frame.rotate}deg)`,
            }}
          >
            <span
              className={cn(
                'absolute -inset-px border-2',
                locked ? 'border-slate-400 border-dashed' : 'border-sky-500',
              )}
            />
            {locked && (
              <span className="absolute -right-3 -top-3 grid size-6 place-items-center rounded-full bg-slate-700 text-white">
                <Lock className="size-3.5" />
              </span>
            )}
            {!locked && !editor.editing && (
              <>
                {sides.map((side) => (
                  <span
                    key={`${side.x}${side.y}`}
                    className={cn(
                      'pointer-events-auto absolute grid touch-none place-items-center',
                      side.x
                        ? 'inset-y-0 my-auto h-9 w-7 cursor-ew-resize'
                        : 'inset-x-0 mx-auto h-7 w-9 cursor-ns-resize',
                    )}
                    style={
                      side.x
                        ? { [side.x < 0 ? 'left' : 'right']: -14 }
                        : { [side.y < 0 ? 'top' : 'bottom']: -14 }
                    }
                    onPointerDown={(event) => onHandle(event, side, frame)}
                  >
                    <span
                      className={cn(
                        'rounded-full border border-sky-600 bg-white shadow',
                        side.x ? 'h-5 w-1.5' : 'h-1.5 w-5',
                      )}
                    />
                  </span>
                ))}
                {CORNERS.map((corner) => (
                  <span
                    key={`${corner.x}${corner.y}`}
                    data-handle={`${corner.x},${corner.y}`}
                    className={cn(
                      'pointer-events-auto absolute grid size-9 touch-none place-items-center',
                      corner.x === corner.y
                        ? 'cursor-nwse-resize'
                        : 'cursor-nesw-resize',
                    )}
                    style={{
                      [corner.x < 0 ? 'left' : 'right']: -18,
                      [corner.y < 0 ? 'top' : 'bottom']: -18,
                    }}
                    onPointerDown={(event) => onHandle(event, corner, frame)}
                  >
                    <span className="size-3.5 rounded-full border-2 border-sky-500 bg-white shadow" />
                  </span>
                ))}
                {single && (
                  <span
                    data-turn
                    className="pointer-events-auto absolute left-1/2 top-full mt-5 grid size-8 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-full border bg-white text-slate-700 shadow-md"
                    onPointerDown={(event) => onTurn(event, frame)}
                  >
                    <RotateCw className="size-4" />
                  </span>
                )}
              </>
            )}
          </div>
        )}
        {note && (
          <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-semibold tabular-nums text-white">
            {note}
          </span>
        )}
      </div>
    </div>
  );
}
