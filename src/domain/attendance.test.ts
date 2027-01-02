import { describe, expect, it } from 'vitest';
import {
  clockRule,
  fixedTimes,
  openShift,
  placeProblem,
  readClock,
} from './attendance';
import type { Attendance } from './payroll';

const outlet = { latitude: -7.47, longitude: 110.21 };
const near = { latitude: -7.4705, longitude: 110.2105 };

describe('tempat absen', () => {
  it('bawaannya wajib di outlet dan berfoto', () => {
    expect(clockRule(outlet)).toEqual({
      point: outlet,
      radius: 150,
      photo: true,
    });
    expect(placeProblem(clockRule(outlet), near)).toBeNull();
    expect(placeProblem(clockRule(outlet), null)).toContain('belum terbaca');
  });
  it('menolak yang jauh dan lokasi palsu', () => {
    const rule = clockRule(outlet);
    expect(
      placeProblem(rule, { latitude: -7.49, longitude: 110.21 }),
    ).toContain('2,2 km');
    expect(placeProblem(rule, { ...near, mock: true })).toContain('palsu');
  });
  it('tidak diperiksa bila dimatikan atau outlet belum punya titik peta', () => {
    expect(
      placeProblem(clockRule({ ...outlet, attendanceRadius: 0 }), null),
    ).toBeNull();
    expect(placeProblem(clockRule({}), null)).toBeNull();
  });
});

describe('shift yang belum ditutup', () => {
  const row = (date: string, inAt: string, outAt: string | null = null) =>
    ({ employeeId: 'ani', date, status: 'hadir', inAt, outAt }) as Attendance;
  const now = Date.parse('2027-01-03T02:00:00+07:00');
  it('tetap bisa ditutup setelah tengah malam', () => {
    const night = row('2027-01-02', '2027-01-02T18:00:00+07:00');
    expect(openShift([night], 'ani', now)).toBe(night);
    expect(openShift([night], 'budi', now)).toBeUndefined();
  });
  it('tidak ditawarkan bila sudah pulang atau sudah terlalu lama', () => {
    expect(
      openShift(
        [
          row(
            '2027-01-02',
            '2027-01-02T08:00:00+07:00',
            '2027-01-02T17:00:00+07:00',
          ),
          row('2027-01-01', '2027-01-01T08:00:00+07:00'),
        ],
        'ani',
        now,
      ),
    ).toBeUndefined();
  });
});

describe('koreksi jam', () => {
  it('membaca jam dalam beberapa bentuk', () => {
    expect(['8.05', '0805', '08:05'].map(readClock)).toEqual([
      '08:05',
      '08:05',
      '08:05',
    ]);
    expect(['', '25.00', '8.7', 'abc'].map(readClock)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
  it('memakai WIB dan mengenali pulang keesokan hari', () => {
    expect(fixedTimes('2027-01-02', '18:00', '02:00')).toEqual({
      inAt: '2027-01-02T11:00:00.000Z',
      outAt: '2027-01-02T19:00:00.000Z',
    });
    expect(fixedTimes('2027-01-02', '', '')).toEqual({
      inAt: null,
      outAt: null,
    });
  });
});
