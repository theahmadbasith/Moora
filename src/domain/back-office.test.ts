import { describe, expect, it } from 'vitest';
import {
  payRows,
  workMinutes,
  type Attendance,
  type Employee,
} from './payroll';
import {
  agingOf,
  owedOf,
  paymentProblem,
  stateOf,
  type Receivable,
} from './receivable';
import { monthlyOf, nextDue } from './recurring';

const note = (part: Partial<Receivable> = {}): Receivable => ({
  id: 'n',
  number: 'N-1',
  outletId: 'a',
  customer: 'Warung Bu Tini',
  phone: '',
  date: '2027-01-01',
  dueDate: '',
  total: 100_000,
  note: '',
  lines: [],
  payments: [],
  isVoid: false,
  ...part,
});
const pay = (amount: number) => ({
  id: `p${amount}`,
  date: '2027-01-02',
  amount,
  method: 'Tunai',
  by: 'Admin',
});

describe('piutang', () => {
  it('sisa tagihan turun tiap pembayaran dan berhenti di nol', () => {
    expect(owedOf(note({ payments: [pay(30_000), pay(20_000)] }))).toBe(50_000);
    expect(owedOf(note({ payments: [pay(100_000)] }))).toBe(0);
    expect(owedOf(note({ isVoid: true }))).toBe(0);
  });
  it('menolak bayar lebih, pecahan, dan nota batal', () => {
    const half = note({ payments: [pay(60_000)] });
    expect(paymentProblem(half, 40_000)).toBeNull();
    expect(paymentProblem(half, 40_001)).toMatch(/melebihi/);
    expect(paymentProblem(half, 0.5)).toMatch(/Isi/);
    expect(paymentProblem(note({ isVoid: true }), 1)).toMatch(/batal/);
  });
  it('membedakan berjalan, lewat tempo, dan lunas', () => {
    const due = note({ dueDate: '2027-01-10' });
    expect(stateOf(due, '2027-01-10')).toBe('berjalan');
    expect(stateOf(due, '2027-01-11')).toBe('lewat');
    expect(stateOf(note({ payments: [pay(100_000)] }), '2030-01-01')).toBe(
      'lunas',
    );
  });
  it('umur piutang menjumlahkan sisa tepat satu kali', () => {
    const list = [
      note({ dueDate: '2027-02-01' }),
      note({ date: '2026-12-31', total: 5_000 }),
      note({ date: '2026-09-01', total: 7_000, payments: [pay(2_000)] }),
      note({ payments: [pay(100_000)] }),
    ];
    const rows = agingOf(list, '2027-01-30');
    expect(rows.map((r) => r.total)).toEqual([100_000, 5_000, 0, 0, 5_000]);
    expect(rows.reduce((n, r) => n + r.total, 0)).toBe(
      list.reduce((n, r) => n + owedOf(r), 0),
    );
  });
});

describe('gaji', () => {
  const people: Employee[] = ['Ani', 'Budi'].map((name) => ({
    id: name,
    name,
    position: '',
    phone: '',
    outletId: 'a',
    isActive: true,
  }));
  const day = (
    employeeId: string,
    date: string,
    part: Partial<Attendance> = {},
  ): Attendance => ({
    id: `${employeeId}_${date}`,
    employeeId,
    outletId: 'a',
    date,
    status: 'hadir',
    inAt: null,
    outAt: null,
    note: '',
    ...part,
  });
  it('menghitung harian, bulanan, uang makan, dan komisi', () => {
    const [ani, budi] = payRows(
      people,
      [
        {
          id: 'Ani',
          type: 'harian',
          amount: 50_000,
          allowance: 10_000,
          commission: 1.5,
        },
        {
          id: 'Budi',
          type: 'bulanan',
          amount: 1_500_000,
          allowance: 0,
          commission: 0,
        },
      ],
      [
        day('Ani', '2027-01-01'),
        day('Ani', '2027-01-02', { outletId: 'b' }),
        day('Ani', '2027-01-03', { status: 'sakit' }),
        day('Ani', '2026-12-31'),
      ],
      [
        { outletId: 'a', date: '2027-01-01', total: 1_000_000 },
        { outletId: 'b', date: '2027-01-02', total: 333_333 },
        { outletId: 'a', date: '2027-01-03', total: 9_000_000 },
      ],
      '2027-01',
    );
    expect(ani).toMatchObject({
      present: 2,
      leave: 1,
      sales: 1_333_333,
      base: 100_000,
      allowance: 20_000,
      commission: 20_000,
      total: 140_000,
    });
    expect(budi.total).toBe(1_500_000);
  });
  it('lama kerja lewat tengah malam tetap benar', () => {
    expect(
      workMinutes({
        inAt: '2027-01-01T15:00:00Z',
        outAt: '2027-01-01T18:30:59Z',
      }),
    ).toBe(210);
    expect(workMinutes({ inAt: '2027-01-01T15:00:00Z', outAt: null })).toBe(0);
  });
});

describe('tagihan rutin', () => {
  it('tanggal 31 kembali ke 31 setelah bulan pendek', () => {
    const feb = nextDue({ every: 'bulan', day: 31, nextDate: '2027-01-31' });
    expect(feb).toBe('2027-02-28');
    expect(nextDue({ every: 'bulan', day: 31, nextDate: feb })).toBe(
      '2027-03-31',
    );
  });
  it('melewati akhir tahun dan tahun kabisat', () => {
    expect(nextDue({ every: 'bulan', day: 5, nextDate: '2026-12-05' })).toBe(
      '2027-01-05',
    );
    expect(nextDue({ every: 'minggu', day: 0, nextDate: '2026-12-28' })).toBe(
      '2027-01-04',
    );
    expect(nextDue({ every: 'tahun', day: 29, nextDate: '2028-02-29' })).toBe(
      '2029-02-28',
    );
  });
  it('perkiraan per bulan', () => {
    expect(monthlyOf({ every: 'tahun', amount: 1_200_000 })).toBe(100_000);
    expect(monthlyOf({ every: 'minggu', amount: 30_000 })).toBe(130_000);
  });
});
