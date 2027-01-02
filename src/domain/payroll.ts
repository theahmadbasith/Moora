/** Karyawan, kehadiran, dan gaji bulanan. */
export type Presence = 'hadir' | 'izin' | 'sakit' | 'alpa';
export const PRESENCES: { value: Presence; label: string }[] = [
  { value: 'hadir', label: 'Hadir' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'alpa', label: 'Tanpa kabar' },
];

export interface Employee {
  id: string;
  name: string;
  position: string;
  phone: string;
  outletId: string;
  isActive: boolean;
  /** Login absen di Firebase Auth. PIN-nya sendiri tidak pernah disimpan di database. */
  loginUid?: string | null;
  loginEmail?: string | null;
}
/** Disimpan terpisah supaya kasir yang mencatat absensi tidak bisa membaca gaji. */
export interface EmployeePay {
  id: string;
  type: 'harian' | 'bulanan';
  amount: number;
  /** Uang makan atau transport tiap hari hadir. */
  allowance: number;
  /** Persen dari penjualan outlet pada hari karyawan hadir. */
  commission: number;
}
export interface Attendance {
  id: string;
  employeeId: string;
  outletId: string;
  date: string;
  status: Presence;
  inAt: string | null;
  outAt: string | null;
  note: string;
  inLat?: number | null;
  inLng?: number | null;
  outLat?: number | null;
  outLng?: number | null;
  by?: string;
  /** Jejak koreksi admin. Hanya bertambah. */
  fixes?: AttendanceFix[];
}
export interface AttendanceFix {
  at: string;
  by: string;
  reason: string;
  before: string;
}
export const attendanceId = (employeeId: string, date: string) =>
  `${employeeId}_${date}`;

export function workMinutes(a: Pick<Attendance, 'inAt' | 'outAt'>): number {
  if (!a.inAt || !a.outAt) return 0;
  return Math.max(
    0,
    Math.floor((Date.parse(a.outAt) - Date.parse(a.inAt)) / 60_000),
  );
}
export const durationText = (minutes: number): string =>
  `${Math.floor(minutes / 60)}j ${minutes % 60}m`;

export interface PayRow {
  employee: Employee;
  present: number;
  leave: number;
  absent: number;
  minutes: number;
  /** Penjualan outlet pada hari hadir, dasar komisi. */
  sales: number;
  base: number;
  allowance: number;
  commission: number;
  total: number;
}

const ZERO: Omit<EmployeePay, 'id'> = {
  type: 'harian',
  amount: 0,
  allowance: 0,
  commission: 0,
};

/** Hari hadir dihitung di outlet tempat absennya, jadi karyawan yang membantu outlet lain mendapat komisi outlet itu. */
export function payRows(
  employees: Employee[],
  pays: EmployeePay[],
  attendance: Attendance[],
  sales: { outletId: string; date: string; total: number }[],
  month: string,
): PayRow[] {
  const payOf = new Map(pays.map((p) => [p.id, p]));
  const sold = new Map(sales.map((s) => [`${s.outletId}|${s.date}`, s.total]));
  const mine = new Map<string, Attendance[]>();
  for (const a of attendance)
    if (a.date.startsWith(`${month}-`))
      mine.set(a.employeeId, [...(mine.get(a.employeeId) ?? []), a]);
  return employees
    .filter((e) => e.isActive || mine.has(e.id))
    .map((employee) => {
      const days = mine.get(employee.id) ?? [];
      const here = days.filter((d) => d.status === 'hadir');
      const pay = payOf.get(employee.id) ?? ZERO;
      const total = here.reduce(
        (sum, d) => sum + (sold.get(`${d.outletId}|${d.date}`) ?? 0),
        0,
      );
      const base =
        pay.type === 'bulanan' ? pay.amount : pay.amount * here.length;
      const allowance = pay.allowance * here.length;
      const commission = Math.round((total * pay.commission) / 100);
      return {
        employee,
        present: here.length,
        leave: days.filter((d) => d.status === 'izin' || d.status === 'sakit')
          .length,
        absent: days.filter((d) => d.status === 'alpa').length,
        minutes: here.reduce((sum, d) => sum + workMinutes(d), 0),
        sales: total,
        base,
        allowance,
        commission,
        total: base + allowance + commission,
      };
    })
    .sort((a, b) => a.employee.name.localeCompare(b.employee.name));
}

/** Satu pengeluaran gaji per orang per bulan, jadi gaji tidak bisa tercatat dua kali. */
export const payExpenseId = (employeeId: string, month: string) =>
  `gaji_${employeeId}_${month}`;
