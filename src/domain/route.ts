/** Rute jalan dari layanan OSRM. Hitungannya dipisah dari peta supaya bisa diuji tanpa internet. */
import { distanceKm, type Point } from './geo';

export type Turn =
  | 'lurus'
  | 'kiri'
  | 'kanan'
  | 'serong-kiri'
  | 'serong-kanan'
  | 'tajam-kiri'
  | 'tajam-kanan'
  | 'putar-balik'
  | 'bundaran'
  | 'mulai'
  | 'tiba';

export interface RouteStep {
  turn: Turn;
  text: string;
  /** Meter yang ditempuh setelah belokan ini. */
  distance: number;
  /** Jarak belokan ini dari titik awal, dalam meter. */
  at: number;
}
export interface Route {
  points: Point[];
  /** Jarak tempuh tiap titik dari awal, dalam meter. */
  along: number[];
  distance: number;
  /** Detik. */
  duration: number;
  steps: RouteStep[];
}

const METERS = 1000;
const MODIFIER: Record<string, Turn> = {
  left: 'kiri',
  right: 'kanan',
  'slight left': 'serong-kiri',
  'slight right': 'serong-kanan',
  'sharp left': 'tajam-kiri',
  'sharp right': 'tajam-kanan',
  straight: 'lurus',
  uturn: 'putar-balik',
};
const SAY: Record<Turn, string> = {
  lurus: 'Lurus',
  kiri: 'Belok kiri',
  kanan: 'Belok kanan',
  'serong-kiri': 'Ambil arah kiri',
  'serong-kanan': 'Ambil arah kanan',
  'tajam-kiri': 'Belok tajam ke kiri',
  'tajam-kanan': 'Belok tajam ke kanan',
  'putar-balik': 'Putar balik',
  bundaran: 'Masuk bundaran',
  mulai: 'Mulai',
  tiba: 'Sampai di tujuan',
};

interface RawStep {
  name?: string;
  ref?: string;
  distance: number;
  maneuver: { type: string; modifier?: string; exit?: number };
}
interface RawRoute {
  distance: number;
  duration: number;
  geometry: { coordinates: [number, number][] };
  legs: { steps: RawStep[] }[];
}

function turnOf({ type, modifier }: RawStep['maneuver']): Turn {
  if (type === 'depart') return 'mulai';
  if (type === 'arrive') return 'tiba';
  if (type === 'roundabout' || type === 'rotary') return 'bundaran';
  return MODIFIER[modifier ?? ''] ?? 'lurus';
}

function sentence(turn: Turn, road: string, exit?: number): string {
  if (turn === 'tiba') return SAY.tiba;
  if (turn === 'mulai') return road ? `Mulai di ${road}` : 'Mulai perjalanan';
  if (turn === 'bundaran')
    return [
      SAY.bundaran,
      exit ? `, keluar di jalan ke-${exit}` : '',
      road ? ` menuju ${road}` : '',
    ].join('');
  if (turn === 'lurus') return road ? `Lurus ke ${road}` : 'Lurus terus';
  return road ? `${SAY[turn]} ke ${road}` : SAY[turn];
}

/** Belokan yang tidak perlu dikatakan: nama jalan berganti tetapi arahnya tetap lurus. */
const silent = (step: RawStep, turn: Turn): boolean =>
  step.maneuver.type.startsWith('exit ') ||
  (turn === 'lurus' && ['new name', 'continue'].includes(step.maneuver.type));

function measure(points: Point[]): number[] {
  let total = 0;
  return points.map((point, index) => {
    if (index) total += distanceKm(points[index - 1], point) * METERS;
    return total;
  });
}

export function readRoute(raw: RawRoute): Route {
  const points = raw.geometry.coordinates.map(([longitude, latitude]) => ({
    latitude,
    longitude,
  }));
  const steps: RouteStep[] = [];
  let at = 0;
  for (const step of raw.legs.flatMap((leg) => leg.steps)) {
    const turn = turnOf(step.maneuver);
    const last = steps.at(-1);
    if (last && silent(step, turn)) last.distance += step.distance;
    else
      steps.push({
        turn,
        text: sentence(turn, step.name || step.ref || '', step.maneuver.exit),
        distance: step.distance,
        at,
      });
    at += step.distance;
  }
  return {
    points,
    along: measure(points),
    distance: raw.distance,
    duration: raw.duration,
    steps,
  };
}

interface Snap {
  point: Point;
  /** Meter dari awal rute. */
  along: number;
  /** Meter dari posisi sebenarnya ke rute. */
  away: number;
}

/** Titik terdekat di garis rute. Bumi dianggap datar karena jaraknya hanya beberapa kilometer. */
export function snapTo(route: Route, me: Point): Snap {
  const scaleX = 111_320 * Math.cos((me.latitude * Math.PI) / 180);
  const scaleY = 110_574;
  const flat = (p: Point) => ({
    x: (p.longitude - me.longitude) * scaleX,
    y: (p.latitude - me.latitude) * scaleY,
  });
  let best: Snap = { point: route.points[0], along: 0, away: Infinity };
  for (let i = 1; i < route.points.length; i++) {
    const a = flat(route.points[i - 1]);
    const b = flat(route.points[i]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const size = dx * dx + dy * dy;
    const t = size
      ? Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / size))
      : 0;
    const x = a.x + t * dx;
    const y = a.y + t * dy;
    const away = Math.hypot(x, y);
    if (away >= best.away) continue;
    best = {
      away,
      along: route.along[i - 1] + t * (route.along[i] - route.along[i - 1]),
      point: {
        latitude: me.latitude + y / scaleY,
        longitude: me.longitude + x / scaleX,
      },
    };
  }
  return best;
}

export interface Progress {
  /** Meter dan detik yang tersisa. */
  distance: number;
  duration: number;
  next: RouteStep;
  /** Meter menuju belokan berikutnya. */
  toNext: number;
  offRoute: boolean;
  arrived: boolean;
}

const ARRIVED_M = 30;
const OFF_ROUTE_M = 60;

/** GPS yang melenceng tidak dianggap keluar rute selama masih dalam batas ketelitiannya. */
export function progressOf(
  route: Route,
  me: Point & { accuracy?: number },
): Progress {
  const { along, away } = snapTo(route, me);
  const total = route.along.at(-1) || 1;
  const left = Math.max(0, total - along);
  const share = left / total;
  // Jarak langkah dari OSRM sedikit berbeda dari hasil ukur garisnya, jadi disamakan skalanya.
  const scale = total / (route.distance || total);
  const next =
    route.steps.find((step) => step.at * scale > along + 5) ??
    route.steps.at(-1)!;
  return {
    distance: left,
    duration: route.duration * share,
    next,
    toNext: Math.max(0, next.at * scale - along),
    offRoute: away > Math.max(OFF_ROUTE_M, (me.accuracy ?? 0) * 1.5),
    arrived: left < ARRIVED_M && away < OFF_ROUTE_M,
  };
}

export function durationText(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} menit`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} jam${rest ? ` ${rest} menit` : ''}`;
}

/** Jam tiba dihitung dari sisa waktu, misalnya "14.05". */
export const arrivalText = (seconds: number, now = new Date()): string =>
  new Date(now.getTime() + seconds * 1000).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
