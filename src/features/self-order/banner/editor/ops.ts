import {
  DEFAULTS,
  MAX_LAYERS,
  heightOf,
  type BannerDesign,
  type Layer,
  type LayerKind,
  type Ratio,
} from '@/banner/model';
import {
  areaOf,
  boxOf,
  scaleLayer,
  tidy,
  union,
  type Area,
  type Heights,
} from './geometry';

export const newId = (): string => crypto.randomUUID();
type Fields<K extends LayerKind> = Partial<
  Omit<Extract<Layer, { kind: K }>, 'kind'>
>;
export const make = <K extends LayerKind>(
  kind: K,
  fields: Fields<K> = {},
): Extract<Layer, { kind: K }> =>
  ({ ...DEFAULTS[kind], id: newId(), ...fields }) as unknown as Extract<
    Layer,
    { kind: K }
  >;

export const room = (design: BannerDesign): number =>
  MAX_LAYERS - design.layers.length;
export const addLayers = (
  design: BannerDesign,
  layers: Layer[],
): BannerDesign => ({
  ...design,
  layers: [...design.layers, ...layers].slice(0, MAX_LAYERS),
});
export const removeLayers = (
  design: BannerDesign,
  ids: string[],
): BannerDesign => ({
  ...design,
  layers: design.layers.filter(
    (layer) => !ids.includes(layer.id) || layer.locked,
  ),
});
export const editLayers = (
  design: BannerDesign,
  ids: string[],
  edit: (layer: Layer) => Layer,
): BannerDesign => ({
  ...design,
  layers: design.layers.map((layer) =>
    ids.includes(layer.id) ? edit(layer) : layer,
  ),
});

/** Memilih satu lapisan berarti memilih seluruh kelompoknya. */
export function withGroup(design: BannerDesign, ids: string[]): string[] {
  const groups = new Set(
    design.layers
      .filter((layer) => ids.includes(layer.id) && layer.group)
      .map((layer) => layer.group),
  );
  return design.layers
    .filter(
      (layer) =>
        ids.includes(layer.id) || (layer.group && groups.has(layer.group)),
    )
    .map((layer) => layer.id);
}

/** Salinan dengan id dan kelompok baru, digeser sedikit supaya terlihat. */
export function copyLayers(layers: Layer[], shift = 3): Layer[] {
  const groups = new Map<string, string>();
  return layers.map((layer) => {
    if (layer.group && !groups.has(layer.group))
      groups.set(layer.group, newId());
    return {
      ...layer,
      id: newId(),
      x: tidy(layer.x + shift),
      y: tidy(layer.y + shift),
      locked: false,
      group: layer.group ? groups.get(layer.group)! : null,
    };
  });
}

export function setGroup(
  design: BannerDesign,
  ids: string[],
  on: boolean,
): BannerDesign {
  const group = on ? newId() : null;
  return editLayers(design, ids, (layer) => ({ ...layer, group }));
}

export type Order = 'depan' | 'naik' | 'turun' | 'belakang';
export function reorder(
  design: BannerDesign,
  ids: string[],
  order: Order,
): BannerDesign {
  const chosen = design.layers.filter((layer) => ids.includes(layer.id));
  const rest = design.layers.filter((layer) => !ids.includes(layer.id));
  if (!chosen.length || !rest.length) return design;
  if (order === 'depan') return { ...design, layers: [...rest, ...chosen] };
  if (order === 'belakang') return { ...design, layers: [...chosen, ...rest] };
  const positions = chosen.map((layer) => design.layers.indexOf(layer));
  // Melewati satu lapisan yang tidak dipilih, bukan satu nomor urut.
  const edge =
    order === 'naik' ? Math.max(...positions) : Math.min(...positions);
  const behind = design.layers
    .slice(0, edge)
    .filter((layer) => !ids.includes(layer.id)).length;
  const at = Math.min(
    rest.length,
    Math.max(0, behind + (order === 'naik' ? 1 : -1)),
  );
  const layers = [...rest.slice(0, at), ...chosen, ...rest.slice(at)];
  return layers.every((layer, index) => layer === design.layers[index])
    ? design
    : { ...design, layers };
}
export function moveLayer(
  design: BannerDesign,
  from: number,
  to: number,
): BannerDesign {
  const layers = [...design.layers];
  layers.splice(to, 0, ...layers.splice(from, 1));
  return { ...design, layers };
}

export type Edge = 'kiri' | 'tengah' | 'kanan' | 'atas' | 'sedang' | 'bawah';
/** Satu lapisan atau satu kelompok diratakan ke kanvas, beberapa lapisan diratakan satu sama lain. */
export function align(
  design: BannerDesign,
  ids: string[],
  edge: Edge,
  heights: Heights,
): BannerDesign {
  const height = heightOf(design.ratio) * 100;
  const chosen = design.layers.filter((layer) => ids.includes(layer.id));
  if (!chosen.length) return design;
  const areas = new Map(
    chosen.map((layer) => [layer.id, areaOf(boxOf(layer, design, heights))]),
  );
  const together =
    chosen.length === 1 ||
    (!!chosen[0].group &&
      chosen.every((layer) => layer.group === chosen[0].group));
  const whole = union([...areas.values()]);
  const goal: Area = together
    ? { left: 0, top: 0, right: 100, bottom: height }
    : whole;
  return editLayers(design, ids, (layer) => {
    const from = together ? whole : areas.get(layer.id)!;
    const shift = {
      kiri: [goal.left - from.left, 0],
      kanan: [goal.right - from.right, 0],
      tengah: [(goal.left + goal.right - from.left - from.right) / 2, 0],
      atas: [0, goal.top - from.top],
      bawah: [0, goal.bottom - from.bottom],
      sedang: [0, (goal.top + goal.bottom - from.top - from.bottom) / 2],
    }[edge];
    return {
      ...layer,
      x: tidy(layer.x + shift[0]),
      y: tidy(layer.y + (shift[1] / height) * 100),
    };
  });
}

/** Jarak antarlapisan dibuat sama. Lapisan paling tepi tetap di tempatnya. */
export function distribute(
  design: BannerDesign,
  ids: string[],
  axis: 'x' | 'y',
  heights: Heights,
): BannerDesign {
  const height = heightOf(design.ratio) * 100;
  const [start, end] =
    axis === 'x' ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
  const items = design.layers
    .filter((layer) => ids.includes(layer.id))
    .map((layer) => ({ layer, area: areaOf(boxOf(layer, design, heights)) }))
    .sort((a, b) => a.area[start] - b.area[start]);
  if (items.length < 3) return design;
  const total = items.reduce(
    (sum, item) => sum + item.area[end] - item.area[start],
    0,
  );
  const gap =
    (items[items.length - 1].area[end] - items[0].area[start] - total) /
    (items.length - 1);
  let cursor = items[0].area[start];
  const shifts = new Map<string, number>();
  for (const item of items) {
    shifts.set(item.layer.id, cursor - item.area[start]);
    cursor += item.area[end] - item.area[start] + gap;
  }
  return editLayers(design, ids, (layer) => {
    const shift = shifts.get(layer.id) ?? 0;
    return axis === 'x'
      ? { ...layer, x: tidy(layer.x + shift) }
      : { ...layer, y: tidy(layer.y + (shift / height) * 100) };
  });
}

/** Mengganti ukuran kanvas. Isinya ikut membesar secukupnya supaya kanvas yang lebih tinggi tidak tampak kosong. */
export function setRatio(design: BannerDesign, ratio: Ratio): BannerDesign {
  if (ratio === design.ratio) return design;
  const factor = Math.min(
    1.7,
    Math.max(0.6, Math.sqrt(heightOf(ratio) / heightOf(design.ratio))),
  );
  const layers = design.layers.map((layer) => {
    const full = layer.w >= 98;
    const next = scaleLayer(
      layer,
      full ? 1 : Math.min(factor, Math.max(1, 94 / layer.w)),
    );
    if (full) return next;
    // Lapisan yang melebar tidak boleh terdorong keluar kanvas.
    const half = next.w / 2;
    const inside = layer.x - layer.w / 2 >= 0 && layer.x + layer.w / 2 <= 100;
    return inside
      ? {
          ...next,
          x: tidy(
            Math.min(
              100 - half,
              Math.max(
                half,
                layer.x + ((next.w - layer.w) / 2) * Math.sign(50 - layer.x),
              ),
            ),
          ),
        }
      : next;
  });
  return { ...design, ratio, layers };
}
