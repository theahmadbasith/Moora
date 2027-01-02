import { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as LibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { WifiOff } from 'lucide-react';
import type { Point } from '@/domain/geo';
import { useThemeHex } from '@/hooks/use-theme-color';
import { useAppConfig } from '@/lib/app-config';
import { cn } from '@/lib/utils';
import { drawRoutes } from './route-layer';
import { localize, styleUrl } from './map-style';
import './map.css';

// Tanpa ini MapLibre mencari pekerjanya di sebelah berkas hasil build, yang tidak pernah ada di sana.
setWorkerUrl(workerUrl);

export interface MapPin {
  id: string;
  name: string;
  point: Point;
  color?: string;
}

interface Props {
  pins: MapPin[];
  /** Posisi perangkat. Arahnya digambar sebagai panah bila diketahui. */
  me?: (Point & { heading?: number | null }) | null;
  /** Garis rute. Yang pertama digambar tebal, sisanya sebagai pilihan lain. */
  routes?: Point[][];
  /** Peta mengikuti posisi perangkat dari dekat. */
  follow?: boolean;
  /** Pengguna menggeser peta sendiri, jadi peta berhenti mengikuti. */
  onDrag?: () => void;
  /** Bila diisi, peta bisa diketuk dan penanda bisa digeser. */
  onPick?: (point: Point) => void;
  onOpen?: (id: string) => void;
  className?: string;
}

const INDONESIA: [number, number] = [118, -2.5];
const FOLLOW_ZOOM = 16.5;
const PIN_COLOR = 'hsl(var(--primary))';
const at = (point: Point): [number, number] => [
  point.longitude,
  point.latitude,
];

/** Penanda dirakit dengan textContent supaya nama outlet tidak pernah dibaca sebagai HTML. */
function pinElement(pin: MapPin, label: boolean): HTMLElement {
  const root = document.createElement('div');
  root.className = 'moora-pin';
  root.tabIndex = 0;
  root.setAttribute('role', 'button');
  root.setAttribute('aria-label', pin.name);
  if (label) {
    const name = document.createElement('b');
    name.textContent = pin.name;
    root.append(name);
  }
  const color = /^#[0-9a-f]{3,8}$/i.test(pin.color ?? '')
    ? pin.color!
    : PIN_COLOR;
  root.insertAdjacentHTML(
    'beforeend',
    `<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43s15-16.4 15-27A15 15 0 1 0 2 16c0 10.6 15 27 15 27Z" style="fill:${color}" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="6" fill="#fff"/></svg>`,
  );
  return root;
}

/** Peta MapLibre. Dimuat terpisah karena pustakanya hanya dipakai di layar outlet. */
export default function MapView({
  pins,
  me,
  routes,
  follow,
  onPick,
  onOpen,
  onDrag,
  className,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LibreMap | null>(null);
  const dark = useAppConfig().theme === 'dark';
  const handlers = useRef({ onPick, onOpen, onDrag });
  handlers.current = { onPick, onOpen, onDrag };
  const meMarker = useRef<Marker | null>(null);
  const hue = useThemeHex(true);
  const moved = useRef(false);
  const [failed, setFailed] = useState(false);
  const picking = !!onPick;

  useEffect(() => {
    let view: LibreMap;
    try {
      view = new LibreMap({
        container: box.current!,
        style: styleUrl(dark),
        center: INDONESIA,
        zoom: 3.6,
        attributionControl: false,
        cooperativeGestures: false,
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 150,
      });
    } catch (e) {
      // Perangkat tanpa WebGL tetap bisa mengisi koordinat lewat tulisan.
      console.warn('[peta]', e);
      setFailed(true);
      return;
    }
    view.touchZoomRotate.disableRotation();
    view.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    view.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    view.on('click', (event) => {
      moved.current = true;
      handlers.current.onPick?.({
        latitude: event.lngLat.lat,
        longitude: event.lngLat.lng,
      });
    });
    view.on('dragstart', () => handlers.current.onDrag?.());
    view.on('load', () => setFailed(false));
    view.on('error', (event) => {
      if (!view.isStyleLoaded()) {
        console.warn('[peta]', event.error?.message);
        setFailed(true);
      }
    });
    map.current = view;
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      map.current = null;
      view.remove();
    };
    // Gaya terang dan gelap diganti di bawah tanpa membuat ulang petanya.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, []);

  const shownStyle = useRef(dark);
  useEffect(() => {
    const view = map.current;
    if (!view) return;
    if (shownStyle.current !== dark) {
      shownStyle.current = dark;
      view.setStyle(styleUrl(dark));
    }
    const apply = () => localize(view, dark);
    view.on('style.load', apply);
    return () => {
      view.off('style.load', apply);
    };
  }, [dark]);

  const key = pins
    .map((pin) => `${pin.id}:${at(pin.point)}:${pin.name}:${pin.color}`)
    .join('|');
  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const markers = pins.map((pin) => {
      const element = pinElement(pin, !picking && pins.length <= 20);
      const marker = new Marker({
        element,
        anchor: 'bottom',
        draggable: picking,
      })
        .setLngLat(at(pin.point))
        .addTo(view);
      if (picking) {
        marker.on('dragend', () => {
          const { lat, lng } = marker.getLngLat();
          moved.current = true;
          handlers.current.onPick?.({ latitude: lat, longitude: lng });
        });
      } else {
        const open = (event: Event) => {
          event.stopPropagation();
          handlers.current.onOpen?.(pin.id);
        };
        element.addEventListener('click', open);
        element.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') open(event);
        });
      }
      return marker;
    });
    // Setelah pengguna menaruh penanda sendiri, peta tidak ikut melompat.
    if (pins.length && !moved.current) {
      const bounds = pins.reduce(
        (area, pin) => area.extend(at(pin.point)),
        new LngLatBounds(),
      );
      view.fitBounds(bounds, {
        maxZoom: 16,
        padding: { top: 84, bottom: 40, left: 64, right: 64 },
        animate: false,
      });
    }
    moved.current = false;
    return () => markers.forEach((marker) => marker.remove());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [key, picking]);

  useEffect(() => {
    const view = map.current;
    if (!view || !me) return;
    const element = document.createElement('div');
    element.className = 'moora-me';
    const marker = new Marker({ element, rotationAlignment: 'map' })
      .setLngLat(at(me))
      .addTo(view);
    meMarker.current = marker;
    return () => {
      marker.remove();
      meMarker.current = null;
    };
    // Penandanya dibuat sekali; posisinya digeser di bawah supaya tidak berkedip tiap detik.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [!me]);
  useEffect(() => {
    const marker = meMarker.current;
    if (!marker || !me) return;
    marker.setLngLat(at(me));
    const heading = me.heading ?? null;
    marker.getElement().toggleAttribute('data-arah', heading !== null);
    if (heading !== null) marker.setRotation(heading);
    if (follow)
      map.current?.easeTo({ center: at(me), zoom: FOLLOW_ZOOM, duration: 700 });
  }, [me, follow]);

  const routeKey = (routes ?? [])
    .map((line) => `${line.length}:${at(line[0])}:${at(line[line.length - 1])}`)
    .join('|');
  const lines = useRef(routes);
  lines.current = routes;
  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const draw = () => drawRoutes(view, lines.current ?? []);
    if (view.isStyleLoaded()) draw();
    // Ganti tema menghapus semua lapisan, jadi garisnya digambar ulang setelah gaya baru siap.
    view.on('style.load', draw);
    const [main] = lines.current ?? [];
    if (main?.length && !follow)
      view.fitBounds(
        main.reduce(
          (area, point) => area.extend(at(point)),
          new LngLatBounds(),
        ),
        { padding: 56, maxZoom: 16, duration: 500 },
      );
    return () => {
      view.off('style.load', draw);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [routeKey, hue, dark]);

  return (
    <div
      className={cn(
        'moora-map relative isolate z-0 overflow-hidden rounded-2xl border bg-muted',
        className ?? 'h-72',
      )}
    >
      <div
        ref={box}
        role="application"
        aria-label="Peta outlet"
        className="size-full"
      />
      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">
            <WifiOff aria-hidden="true" className="mx-auto mb-2 size-7" />
            Peta belum bisa dimuat. Periksa internet, lalu buka lagi halaman
            ini.
          </p>
        </div>
      )}
    </div>
  );
}
