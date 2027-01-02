import { describe, expect, it } from 'vitest';
import {
  arrivalText,
  durationText,
  progressOf,
  readRoute,
  snapTo,
} from './route';

/** Kira-kira 1.113 m ke timur, lalu 1.106 m ke utara. */
const raw = {
  distance: 2_219,
  duration: 300,
  geometry: {
    coordinates: [
      [110.0, 0],
      [110.005, 0],
      [110.01, 0],
      [110.01, 0.01],
    ] as [number, number][],
  },
  legs: [
    {
      steps: [
        {
          name: 'Jalan Mawar',
          distance: 500,
          maneuver: { type: 'depart', modifier: 'right' },
        },
        {
          name: 'Jalan Melati',
          distance: 613,
          maneuver: { type: 'new name', modifier: 'straight' },
        },
        {
          name: 'Jalan Kenanga',
          distance: 1_106,
          maneuver: { type: 'turn', modifier: 'left' },
        },
        {
          name: '',
          distance: 0,
          maneuver: { type: 'arrive', modifier: 'straight' },
        },
      ],
    },
  ],
};
const route = readRoute(raw);
const at = (longitude: number, latitude: number, accuracy?: number) => ({
  longitude,
  latitude,
  accuracy,
});

describe('petunjuk rute', () => {
  it('ditulis dalam bahasa Indonesia', () => {
    expect(route.steps.map((step) => step.text)).toEqual([
      'Mulai di Jalan Mawar',
      'Belok kiri ke Jalan Kenanga',
      'Sampai di tujuan',
    ]);
  });
  it('menggabungkan jalan lurus yang hanya berganti nama', () => {
    expect(route.steps[0].distance).toBe(1_113);
    expect(route.steps[1].at).toBe(1_113);
  });
  it('menyebut jalan keluar bundaran', () => {
    const { steps } = readRoute({
      ...raw,
      legs: [
        {
          steps: [
            {
              name: 'Jalan Raya',
              distance: 40,
              maneuver: { type: 'roundabout', modifier: 'left', exit: 2 },
            },
            {
              name: 'Jalan Raya',
              distance: 60,
              maneuver: { type: 'exit roundabout', modifier: 'left' },
            },
          ],
        },
      ],
    });
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      text: 'Masuk bundaran, keluar di jalan ke-2 menuju Jalan Raya',
      distance: 100,
    });
  });
});

describe('kemajuan perjalanan', () => {
  it('menempelkan posisi ke garis rute', () => {
    const snap = snapTo(route, at(110.005, 0.0002));
    expect(snap.away).toBeGreaterThan(20);
    expect(snap.away).toBeLessThan(24);
    expect(snap.point.latitude).toBeCloseTo(0, 6);
  });
  it('menghitung belokan berikutnya dan sisa jaraknya', () => {
    const now = progressOf(route, at(110.005, 0));
    expect(now.next.text).toContain('Belok kiri');
    expect(now.toNext).toBeGreaterThan(540);
    expect(now.toNext).toBeLessThan(570);
    expect(now.duration).toBeGreaterThan(220);
    expect(now.duration).toBeLessThan(230);
  });
  it('tahu saat keluar dari rute', () => {
    expect(progressOf(route, at(110.005, 0.002)).offRoute).toBe(true);
    expect(progressOf(route, at(110.005, 0.0002)).offRoute).toBe(false);
  });
  it('memaklumi GPS yang tidak teliti', () => {
    expect(progressOf(route, at(110.005, 0.0008, 100)).offRoute).toBe(false);
  });
  it('menyatakan tiba di dekat tujuan', () => {
    const now = progressOf(route, at(110.01, 0.0099));
    expect(now.arrived).toBe(true);
    expect(now.next.turn).toBe('tiba');
  });
});

describe('waktu tempuh', () => {
  it.each([
    [10, '1 menit'],
    [1_500, '25 menit'],
    [3_600, '1 jam'],
    [5_700, '1 jam 35 menit'],
  ])('%i detik menjadi %s', (seconds, text) => {
    expect(durationText(seconds)).toBe(text);
  });
  it('menghitung jam tiba', () => {
    const now = new Date(2027, 0, 2, 13, 50);
    expect(arrivalText(900, now)).toBe('14.05');
  });
});
