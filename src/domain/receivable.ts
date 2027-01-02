/** Piutang: nota yang barangnya sudah diterima pelanggan tetapi belum lunas. */
export interface ReceivablePayment {
  id: string;
  date: string;
  amount: number;
  method: string;
  by: string;
}
export interface Receivable {
  id: string;
  number: string;
  outletId: string;
  customer: string;
  phone: string;
  /** Tanggal yyyy-mm-dd. */
  date: string;
  dueDate: string;
  total: number;
  note: string;
  lines: { name: string; qty: number; amount: number }[];
  payments: ReceivablePayment[];
  /** Dibatalkan berarti tidak akan ditagih lagi. */
  isVoid: boolean;
}

export const paidOf = (r: Pick<Receivable, 'payments'>): number =>
  r.payments.reduce((sum, p) => sum + p.amount, 0);
export const owedOf = (r: Receivable): number =>
  r.isVoid ? 0 : Math.max(0, r.total - paidOf(r));

export type ReceivableState = 'lunas' | 'berjalan' | 'lewat' | 'batal';
export function stateOf(r: Receivable, today: string): ReceivableState {
  if (r.isVoid) return 'batal';
  if (!owedOf(r)) return 'lunas';
  return r.dueDate && r.dueDate < today ? 'lewat' : 'berjalan';
}

export const daysBetween = (from: string, to: string): number =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

export const AGES = [
  { label: 'Belum jatuh tempo', max: 0 },
  { label: '1 sampai 30 hari', max: 30 },
  { label: '31 sampai 60 hari', max: 60 },
  { label: '61 sampai 90 hari', max: 90 },
  { label: 'Lebih dari 90 hari', max: Infinity },
] as const;

/** Umur piutang dihitung dari jatuh tempo; tanpa jatuh tempo dihitung dari tanggal nota. */
export function agingOf(list: Receivable[], today: string) {
  const rows = AGES.map(({ label }) => ({ label, count: 0, total: 0 }));
  for (const r of list) {
    const owed = owedOf(r);
    if (!owed) continue;
    const late = daysBetween(r.dueDate || r.date, today);
    const row = rows[AGES.findIndex((age) => late <= age.max)];
    row.count += 1;
    row.total += owed;
  }
  return rows;
}

export function paymentProblem(r: Receivable, amount: number): string | null {
  if (r.isVoid) return 'Piutang ini sudah dibatalkan.';
  if (!Number.isInteger(amount) || amount <= 0) return 'Isi jumlah bayarnya.';
  if (amount > owedOf(r)) return 'Jumlah bayar melebihi sisa tagihan.';
  return null;
}
