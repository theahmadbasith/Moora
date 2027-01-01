import type { Point } from '@/domain/geo';
import { callNative, hasNativeBridge } from './native-bridge';

const DENIED = 'Izin lokasi ditolak. Aktifkan di pengaturan perangkat.';

/** Posisi perangkat. Android memakai GPS lewat kode native, selain itu layanan lokasi browser. */
export function currentLocation(): Promise<Point> {
  // Menunggu dialog izin dan GPS pertama kali bisa lama.
  if (hasNativeBridge()) return callNative<Point>('location.get', {}, 60_000);
  if (!navigator.geolocation)
    return Promise.reject(
      new Error('Perangkat ini tidak punya layanan lokasi.'),
    );
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ latitude: coords.latitude, longitude: coords.longitude }),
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

export interface Place {
  name: string;
  detail: string;
  point: Point;
}
interface NominatimRow {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
}
const NOMINATIM = 'https://nominatim.openstreetmap.org';

async function ask<T>(path: string): Promise<T> {
  const response = await fetch(
    `${NOMINATIM}${path}&format=jsonv2&accept-language=id`,
    { signal: AbortSignal.timeout(12_000) },
  ).catch(() => null);
  if (!response?.ok)
    throw new Error('Pencarian alamat sedang tidak bisa dihubungi.');
  return response.json() as Promise<T>;
}

/** Hanya dipanggil saat pengguna menekan cari, sesuai aturan pemakaian Nominatim. */
export async function findPlaces(text: string): Promise<Place[]> {
  const rows = await ask<NominatimRow[]>(
    `/search?q=${encodeURIComponent(text)}&countrycodes=id&limit=6`,
  );
  return rows.map((row) => {
    const [first, ...rest] = row.display_name.split(', ');
    return {
      name: row.name || first,
      detail: rest.join(', '),
      point: { latitude: Number(row.lat), longitude: Number(row.lon) },
    };
  });
}

export async function addressOf(point: Point): Promise<string> {
  const row = await ask<NominatimRow>(
    `/reverse?lat=${point.latitude}&lon=${point.longitude}`,
  );
  return row.display_name ?? '';
}
