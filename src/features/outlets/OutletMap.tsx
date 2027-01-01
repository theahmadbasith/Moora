import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Point } from '@/domain/geo';

const INDONESIA: L.LatLngTuple = [-2.5, 118];
const pin = (color: string) => L.divIcon({
  className: '', iconSize: [32, 42], iconAnchor: [16, 42], popupAnchor: [0, -38],
  html: `<svg width="32" height="42" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg"><path d="M16 41C16 41 30 25 30 15A14 14 0 1 0 2 15C2 25 16 41 16 41Z" fill="${/^#[0-9a-f]{3,8}$/i.test(color) ? color : '#0567c4'}" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>`,
});
export interface MapPin { id: string; name: string; point: Point; color?: string }

interface Props {
  pins: MapPin[];
  /** Bila diisi, peta bisa diketuk dan penanda bisa digeser. */
  onPick?: (point: Point) => void;
  onOpen?: (id: string) => void;
  className?: string;
}

/** Peta OpenStreetMap. Dimuat terpisah karena pustakanya hanya dipakai di layar outlet. */
export default function OutletMap({ pins, onPick, onOpen, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>();
  const layer = useRef<L.LayerGroup>();
  const handlers = useRef({ onPick, onOpen });
  handlers.current = { onPick, onOpen };
  const moved = useRef(false);

  useEffect(() => {
    const m = L.map(box.current!, { center: INDONESIA, zoom: 5, scrollWheelZoom: !onPick });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
    m.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', e => { moved.current = true; handlers.current.onPick?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }); });
    map.current = m;
    // Ukuran kotak baru pasti setelah dialog selesai terbuka.
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(box.current!);
    return () => { observer.disconnect(); m.remove(); };
  }, []);

  const key = pins.map(p => `${p.id}:${p.point.latitude},${p.point.longitude}:${p.name}`).join('|');
  useEffect(() => {
    const m = map.current!;
    layer.current!.clearLayers();
    for (const p of pins) {
      const marker = L.marker([p.point.latitude, p.point.longitude], { icon: pin(p.color ?? '#0567c4'), draggable: !!onPick, title: p.name, alt: p.name });
      if (onPick) marker.on('dragend', () => { const at = marker.getLatLng(); moved.current = true; handlers.current.onPick?.({ latitude: at.lat, longitude: at.lng }); });
      else marker.on('click', () => handlers.current.onOpen?.(p.id));
      marker.bindTooltip(document.createTextNode(p.name) as unknown as HTMLElement, { direction: 'top', offset: [0, -40], permanent: !onPick && pins.length <= 12 });
      marker.addTo(layer.current!);
    }
    // Setelah pengguna menaruh penanda sendiri, peta tidak ikut melompat.
    if (pins.length && !moved.current) m.fitBounds(L.latLngBounds(pins.map(p => [p.point.latitude, p.point.longitude])), { maxZoom: 16, padding: [48, 48], animate: false });
    moved.current = false;
  }, [key]);

  return <div ref={box} role="application" aria-label="Peta outlet" className={`isolate z-0 overflow-hidden rounded-xl border ${className ?? 'h-64'}`} />;
}
