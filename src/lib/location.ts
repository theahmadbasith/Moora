import type { Point } from '@/domain/geo';
import { readPlaces, type Place } from '@/domain/place';
import { readRoute, type Route } from '@/domain/route';
import { callNative, hasNativeBridge } from './native-bridge';

const DENIED = 'Izin lokasi ditolak. Aktifkan di pengaturan perangkat.';

/** Posisi perangkat. Android memakai GPS lewat kode native, selain itu layanan lokasi browser. */
export function currentLocation(): Promise<Fix> {
  // Menunggu dialog izin dan GPS pertama kali bisa lama.
  if (hasNativeBridge()) return callNative<Fix>('location.get', {}, 60_000);
  if (!navigator.geolocation)
    return Promise.reject(
      new Error('Perangkat ini tidak punya layanan lokasi.'),
    );
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        }),
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? DENIED
              : 'Lokasi belum ditemukan. Coba di dekat jendela, atau ketuk peta.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
}

export interface Fix extends Point {
  /** Meter. Semakin kecil semakin teliti. */
  accuracy?: number;
  /** Arah gerak dalam derajat dari utara. Kosong saat diam. */
  heading?: number | null;
  speed?: number | null;
  /** Android menandai posisi yang dibuat aplikasi pengubah lokasi. */
  mock?: boolean;
}

/** Posisi terus-menerus untuk penunjuk jalan. Mengembalikan fungsi untuk menghentikannya. */
export function watchLocation(
  each: (fix: Fix) => void,
  failed: (error: Error) => void,
): () => void {
  if (hasNativeBridge()) {
    const hooks = window as unknown as { __mooraLocation?: (fix: Fix) => void };
    hooks.__mooraLocation = each;
    callNative('location.watch', {}, 60_000).catch(failed);
    return () => {
      delete hooks.__mooraLocation;
      void callNative('location.stop').catch(() => undefined);
    };
  }
  if (!navigator.geolocation) {
    failed(new Error('Perangkat ini tidak punya layanan lokasi.'));
    return () => undefined;
  }
  const id = navigator.geolocation.watchPosition(
    ({ coords }) =>
      each({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        heading: Number.isFinite(coords.heading) ? coords.heading : null,
        speed: coords.speed,
      }),
    (error) => {
      // Sinyal yang hilang sebentar di terowongan tidak menghentikan perjalanan.
      if (error.code === error.PERMISSION_DENIED) failed(new Error(DENIED));
    },
    { enableHighAccuracy: true, maximumAge: 1_000, timeout: 20_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** Batas waktu digabung dengan pembatalan dari halaman. AbortSignal.any belum ada di WebView Android lama. */
function within(ms: number, signal?: AbortSignal): AbortSignal {
  const control = new AbortController();
  const stop = () => control.abort();
  const timer = setTimeout(stop, ms);
  signal?.addEventListener('abort', stop, { once: true });
  control.signal.addEventListener('abort', () => clearTimeout(timer), {
    once: true,
  });
  if (signal?.aborted) stop();
  return control.signal;
}

const PHOTON = 'https://photon.komoot.io/api/';
/** Batas wilayah Indonesia: barat, selatan, timur, utara. */
const INDONESIA = '94.5,-11.5,141.5,6.5';
const cache = new Map<string, Place[]>();
const CACHE_SIZE = 60;

/** Saran tempat selagi mengetik. Yang dekat dengan `near` didahulukan. */
export async function findPlaces(
  text: string,
  near?: Point | null,
  signal?: AbortSignal,
): Promise<Place[]> {
  const params = new URLSearchParams({
    q: text,
    limit: '8',
    bbox: INDONESIA,
  });
  if (near) {
    // Dibulatkan sekitar satu kilometer: cukup untuk mengurutkan tanpa membagikan posisi persisnya.
    params.set('lat', near.latitude.toFixed(2));
    params.set('lon', near.longitude.toFixed(2));
  }
  const key = params.toString().toLowerCase();
  const known = cache.get(key);
  if (known) return known;
  const response = await fetch(`${PHOTON}?${params}`, {
    signal: within(12_000, signal),
  }).catch(() => null);
  if (signal?.aborted) return [];
  if (!response?.ok)
    throw new Error('Pencarian tempat sedang tidak bisa dihubungi.');
  const places = readPlaces(await response.json(), near);
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
  cache.set(key, places);
  return places;
}

/** Alamat dari satu titik. Hanya dipanggil saat tombolnya ditekan, sesuai aturan pemakaian Nominatim. */
export async function addressOf(point: Point): Promise<string> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?lat=${point.latitude}&lon=${point.longitude}&format=jsonv2&accept-language=id`,
    { signal: AbortSignal.timeout(12_000) },
  ).catch(() => null);
  if (!response?.ok)
    throw new Error('Pencarian alamat sedang tidak bisa dihubungi.');
  const row = (await response.json()) as { display_name?: string };
  return row.display_name ?? '';
}

const ROUTER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';

/** Rute jalan dari satu titik ke titik lain. Yang pertama paling cepat, sisanya pilihan lain. */
export async function findRoutes(
  from: Point,
  to: Point,
  signal?: AbortSignal,
): Promise<Route[]> {
  const pair = (p: Point) =>
    `${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`;
  const response = await fetch(
    `${ROUTER}${pair(from)};${pair(to)}?overview=full&geometries=geojson&steps=true&alternatives=true`,
    { signal: within(20_000, signal) },
  ).catch(() => null);
  if (signal?.aborted) return [];
  if (!response)
    throw new Error('Layanan rute tidak bisa dihubungi. Periksa internet.');
  const answer = (await response.json().catch(() => null)) as {
    code?: string;
    routes?: Parameters<typeof readRoute>[0][];
  } | null;
  if (answer?.code === 'NoRoute' || answer?.code === 'NoSegment')
    throw new Error('Tidak ada jalan yang menghubungkan kedua tempat ini.');
  if (answer?.code !== 'Ok' || !answer.routes?.length)
    throw new Error('Layanan rute sedang sibuk. Coba lagi sebentar.');
  return answer.routes.map(readRoute);
}
