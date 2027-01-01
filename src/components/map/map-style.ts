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

type DarkPaint = [layer: RegExp, property: string, value: string];

/** Dasarnya biru malam seperti layar Moora. Jalan lebih terang dari dasarnya supaya arahnya terbaca. */
const PAINT_DARK: DarkPaint[] = [
  [/^background$/, 'background-color', '#131f33'],
  [/^water$/, 'fill-color', '#0b3258'],
  [/^waterway$/, 'line-color', '#14436f'],
  [/^landuse_residential$/, 'fill-color', '#172439'],
  [/^(landcover_wood|landuse_park)$/, 'fill-color', '#16322f'],
  [/^building$/, 'fill-color', '#1b2a42'],
  [/^building$/, 'fill-outline-color', '#23344f'],
  [/^highway_path$/, 'line-color', '#2b3c57'],
  [/^highway_minor$/, 'line-color', '#33465f'],
  [/^highway_(major|motorway)_casing$/, 'line-color', '#1a293f'],
  [/^highway_major_(inner|subtle)$/, 'line-color', '#4b6180'],
  [/^highway_motorway_(inner|subtle)$/, 'line-color', '#8a7446'],
  [/^railway.*dashline$/, 'line-color', '#131f33'],
  [/^railway(_transit|_minor)?$/, 'line-color', '#3c4a61'],
  [/^boundary/, 'line-color', '#5b6c87'],
  [/^highway_name/, 'text-color', '#a9b8cd'],
  [/^(highway_name|place_|water_name)/, 'text-halo-color', '#0e1828'],
  [/^place_/, 'text-color', '#dbe5f2'],
  [/^water_name$/, 'text-color', '#8fbce6'],
];

/** Warna gelap untuk satu lapisan peta, sebagai pasangan sifat dan nilainya. */
export const darkPaint = (layer: string): [string, string][] =>
  PAINT_DARK.filter(([name]) => name.test(layer)).map(([, property, value]) => [
    property,
    value,
  ]);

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
  for (const layer of style?.layers ?? [])
    for (const [property, value] of darkPaint(layer.id))
      map.setPaintProperty(layer.id, property as 'fill-color', value);
}
