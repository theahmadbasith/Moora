import type { GeoJSONSource, Map as LibreMap } from 'maplibre-gl';
import type { Point } from '@/domain/geo';
import { primaryHex } from '@/domain/theme';
import { currentHue } from '@/hooks/use-theme-color';

const SOURCE = 'moora-rute';

/** Menggambar atau mengganti garis rute. Pilihan lain di bawah, rute utama di atasnya. */
export function drawRoutes(map: LibreMap, routes: Point[][]): void {
  const data = {
    type: 'FeatureCollection' as const,
    features: routes.map((line, index) => ({
      type: 'Feature' as const,
      properties: { main: index === 0 },
      geometry: {
        type: 'LineString' as const,
        coordinates: line.map((p) => [p.longitude, p.latitude]),
      },
    })),
  };
  const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
  if (source) source.setData(data);
  else {
    map.addSource(SOURCE, { type: 'geojson', data });
    const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
    map.addLayer({
      id: `${SOURCE}-lain`,
      type: 'line',
      source: SOURCE,
      filter: ['!', ['get', 'main']],
      layout: round,
      paint: { 'line-color': '#8494ab', 'line-width': 5, 'line-opacity': 0.7 },
    });
    map.addLayer({
      id: `${SOURCE}-tepi`,
      type: 'line',
      source: SOURCE,
      filter: ['get', 'main'],
      layout: round,
      paint: { 'line-color': '#ffffff', 'line-width': 10 },
    });
    map.addLayer({
      id: `${SOURCE}-utama`,
      type: 'line',
      source: SOURCE,
      filter: ['get', 'main'],
      layout: round,
      paint: { 'line-color': primaryHex(currentHue()), 'line-width': 6 },
    });
  }
  map.setPaintProperty(
    `${SOURCE}-utama`,
    'line-color',
    primaryHex(currentHue()),
  );
}
