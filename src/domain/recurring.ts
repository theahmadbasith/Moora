/** Tagihan rutin: sewa, listrik, internet, dan biaya lain yang berulang. */
export type Every = 'minggu' | 'bulan' | 'tahun';
export const EVERY: { value: Every; label: string }[] = [
  { value: 'minggu', label: 'Tiap minggu' },
  { value: 'bulan', label: 'Tiap bulan' },
  { value: 'tahun', label: 'Tiap tahun' },
];

export interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  outletId: string | null;
  every: Every;
  /** Tanggal asal. Tagihan tanggal 31 tetap kembali ke 31 setelah melewati bulan pendek. */
  day: number;
  nextDate: string;
  isActive: boolean;
}

const iso = (year: number, month: number, day: number): string => {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last)))
    .toISOString()
    .slice(0, 10);
};

export function nextDue(
  bill: Pick<RecurringBill, 'every' | 'day' | 'nextDate'>,
): string {
  const [year, month, day] = bill.nextDate.split('-').map(Number);
  if (bill.every === 'minggu')
    return new Date(Date.UTC(year, month - 1, day + 7))
      .toISOString()
      .slice(0, 10);
  return bill.every === 'bulan'
    ? iso(year, month, bill.day)
    : iso(year + 1, month - 1, bill.day);
}

/** Satu pembayaran per tagihan per jatuh tempo, jadi dua ketukan tidak menjadi dua pengeluaran. */
export const billExpenseId = (bill: Pick<RecurringBill, 'id' | 'nextDate'>) =>
  `tagihan_${bill.id}_${bill.nextDate}`;

/** Jumlah per bulan, untuk perkiraan biaya tetap. */
export const monthlyOf = (
  bill: Pick<RecurringBill, 'every' | 'amount'>,
): number =>
  Math.round(
    bill.every === 'bulan'
      ? bill.amount
      : bill.every === 'tahun'
        ? bill.amount / 12
        : (bill.amount * 52) / 12,
  );
