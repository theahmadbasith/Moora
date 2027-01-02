/** Hasil pencarian tempat dari Photon, mesin pencari di atas data OpenStreetMap. */
import { distanceKm, type Point } from './geo';

export interface Place {
  name: string;
  detail: string;
  kind: string;
  point: Point;
  /** Kilometer dari posisi pencari, bila diketahui. */
  distance?: number;
}

const KINDS: Record<string, string> = {
  restaurant: 'Rumah makan',
  cafe: 'Kafe',
  fast_food: 'Makanan cepat saji',
  food_court: 'Pujasera',
  marketplace: 'Pasar',
  mall: 'Pusat perbelanjaan',
  supermarket: 'Supermarket',
  convenience: 'Minimarket',
  school: 'Sekolah',
  university: 'Kampus',
  college: 'Kampus',
  hospital: 'Rumah sakit',
  clinic: 'Klinik',
  pharmacy: 'Apotek',
  place_of_worship: 'Tempat ibadah',
  bank: 'Bank',
  atm: 'ATM',
  fuel: 'SPBU',
  hotel: 'Hotel',
  guest_house: 'Penginapan',
  police: 'Kantor polisi',
  townhall: 'Kantor pemerintah',
  parking: 'Parkir',
  station: 'Stasiun',
  bus_station: 'Terminal',
  aerodrome: 'Bandara',
  attraction: 'Tempat wisata',
  museum: 'Museum',
  park: 'Taman',
  village: 'Desa',
  suburb: 'Kelurahan',
  town: 'Kota',
  city: 'Kota',
  hamlet: 'Dusun',
  neighbourhood: 'Lingkungan',
};
const BY_KEY: Record<string, string> = {
  highway: 'Jalan',
  shop: 'Toko',
  office: 'Kantor',
  building: 'Bangunan',
  place: 'Wilayah',
  amenity: 'Tempat umum',
  tourism: 'Tempat wisata',
};

type Properties = Record<string, string | undefined>;
interface Feature {
  properties?: Properties;
  geometry?: { coordinates?: [number, number] };
}

const kindOf = (p: Properties): string =>
  KINDS[p.osm_value ?? ''] ?? BY_KEY[p.osm_key ?? ''] ?? 'Tempat';

export function readPlaces(raw: unknown, near?: Point | null): Place[] {
  const features = (raw as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  return features.flatMap(({ properties: p, geometry }) => {
    const [longitude, latitude] = geometry?.coordinates ?? [];
    if (!p || latitude === undefined || longitude === undefined) return [];
    const street = [p.street, p.housenumber].filter(Boolean).join(' ');
    const name = p.name || street || p.locality || p.district || p.city;
    if (!name) return [];
    const detail = [
      ...new Set(
        [street, p.locality, p.district, p.city, p.state].filter(
          (part): part is string => !!part && part !== name,
        ),
      ),
    ].join(', ');
    // Satu gedung sering tercatat sebagai titik dan bangunan sekaligus.
    const key = `${name}|${latitude.toFixed(3)}|${longitude.toFixed(3)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const point = { latitude, longitude };
    return [
      {
        name,
        detail,
        kind: kindOf(p),
        point,
        ...(near && { distance: distanceKm(near, point) }),
      },
    ];
  });
}
