import { describe, expect, it } from 'vitest';
import { readPlaces } from './place';

const mall = {
  properties: {
    osm_key: 'shop',
    osm_value: 'mall',
    name: 'Malioboro Mall',
    street: 'Mataram',
    housenumber: '31',
    locality: 'Sosrokusuman',
    city: 'Yogyakarta',
    state: 'Daerah Istimewa Yogyakarta',
  },
  geometry: { coordinates: [110.3666, -7.7933] as [number, number] },
};

describe('hasil pencarian tempat', () => {
  it('menulis nama, jenis, dan alamatnya', () => {
    expect(readPlaces({ features: [mall] })[0]).toMatchObject({
      name: 'Malioboro Mall',
      kind: 'Pusat perbelanjaan',
      detail:
        'Mataram 31, Sosrokusuman, Yogyakarta, Daerah Istimewa Yogyakarta',
      point: { latitude: -7.7933, longitude: 110.3666 },
    });
  });
  it('menghitung jarak bila posisinya diketahui', () => {
    const near = { latitude: -7.7933, longitude: 110.3766 };
    const [place] = readPlaces({ features: [mall] }, near);
    expect(place.distance).toBeGreaterThan(1);
    expect(place.distance).toBeLessThan(1.2);
  });
  it('menghapus hasil kembar di titik yang sama', () => {
    expect(readPlaces({ features: [mall, mall] })).toHaveLength(1);
  });
  it('memakai nama jalan bila tempatnya tidak bernama', () => {
    const house = {
      ...mall,
      properties: { street: 'Jalan Mawar', housenumber: '5', city: 'Solo' },
    };
    expect(readPlaces({ features: [house] })[0]).toMatchObject({
      name: 'Jalan Mawar 5',
      detail: 'Solo',
      kind: 'Tempat',
    });
  });
  it.each([null, {}, { features: [{}] }, { message: 'galat' }])(
    'tidak gagal untuk jawaban yang rusak',
    (raw) => {
      expect(readPlaces(raw)).toEqual([]);
    },
  );
});
