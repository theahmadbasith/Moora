import type {
  ExpressionSpecification,
  Map as LibreMap,
  StyleSpecification,
} from 'maplibre-gl';

/** Peta vektor OpenFreeMap: tanpa kunci dan tanpa batas pemakaian. Datanya dari OpenStreetMap. */
const SOURCE = 'https://tiles.openfreemap.org/styles/';
export const styleUrl = (dark: boolean): string =>
  `${SOURCE}${dark ? 'dark' : 'bright'}`;

/** Nama tempat memakai bahasa Indonesia bila ada, lalu nama setempat. */
const LOCAL_NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:id'],
  ['get', 'name'],
  ['get', 'name:latin'],
];

const PAINT_DARK: [string, string, string][] = [
  ['background', 'background-color', '#0f1b2e'],
  ['water', 'fill-color', '#0a2540'],
];

export function localize(map: LibreMap, dark: boolean): void {
  const style = map.getStyle() as StyleSpecification | undefined;
  for (const layer of style?.layers ?? []) {
    if (layer.type !== 'symbol') continue;
    const text = JSON.stringify(layer.layout?.['text-field'] ?? '');
    // Nomor jalan tetap apa adanya.
    if (text.includes('name'))
      map.setLayoutProperty(layer.id, 'text-field', LOCAL_NAME);
  }
  if (!dark) return;
  for (const [id, property, value] of PAINT_DARK)
    if (map.getLayer(id))
      map.setPaintProperty(id, property as 'fill-color', value);
}
