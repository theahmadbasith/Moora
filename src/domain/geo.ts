export interface Point {
  latitude: number;
  longitude: number;
}

const valid = (latitude: number, longitude: number): Point | null =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  Math.abs(latitude) <= 90 &&
  Math.abs(longitude) <= 180 &&
  (latitude !== 0 || longitude !== 0)
    ? {
        latitude: Number(latitude.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
      }
    : null;

/** Membaca "-7.47, 110.21" atau tautan panjang Google Maps. Titik tempat didahulukan dari titik tengah peta. */
export function parsePoint(text: string): Point | null {
  const number = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const match =
    text.match(new RegExp(`!3d${number}!4d${number}`)) ??
    text.match(
      new RegExp(
        `[?&](?:q|query|ll|destination)=${number}(?:,|%2C)\\s*${number}`,
        'i',
      ),
    ) ??
    text.match(new RegExp(`@${number},${number}`)) ??
    text.match(new RegExp(`^\\s*${number}\\s*[,; ]\\s*${number}\\s*$`));
  return match ? valid(Number(match[1]), Number(match[2])) : null;
}

export const pointOf = (
  row?: { latitude?: number | null; longitude?: number | null } | null,
): Point | null =>
  row?.latitude == null || row.longitude == null
    ? null
    : valid(Number(row.latitude), Number(row.longitude));

/** Jarak garis lurus dalam kilometer. */
export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const distanceText = (km: number) =>
  km < 1
    ? `${Math.max(10, Math.round(km * 100) * 10)} m`
    : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`;
/** Membuka penunjuk arah Google Maps ke titik ini dari posisi perangkat. */
export const directionsUrl = (p: Point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`;
export const mapsUrl = (p: Point) =>
  `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;
