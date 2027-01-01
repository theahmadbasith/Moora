/** Pembayaran kasir: boleh beberapa metode dan beberapa orang dalam satu tagihan. */
export interface PaymentEntry {
  methodId: string | number;
  methodName: string;
  amount: number;
  date: string;
  fee?: number;
  ref?: string;
}
interface MethodLike {
  category?: string;
  provider?: string;
}

export const isDigital = (m?: MethodLike | null): boolean =>
  !!m && m.category !== 'tunai' && (m.provider ?? 'manual') !== 'manual';

/** Biaya Midtrans ditanggung pelanggan, dihitung dari bagian yang dibayar lewat Midtrans saja. */
export function digitalFee(
  m: MethodLike | null | undefined,
  amount: number,
): number {
  if (!isDigital(m) || amount <= 0) return 0;
  if (m!.category === 'qris') return Math.round(amount * 0.007);
  if (m!.category === 'e-wallet') return Math.round(amount * 0.02);
  if (m!.category === 'transfer') return 4000;
  return Math.round(amount * 0.03);
}

export function paymentState(due: number, payments: PaymentEntry[]) {
  const fee = payments.reduce((n, p) => n + (p.fee ?? 0), 0);
  const paid = payments.reduce((n, p) => n + p.amount, 0);
  const total = due + fee;
  return {
    fee,
    total,
    paid,
    remaining: Math.max(0, total - paid),
    change: Math.max(0, paid - total),
    settled: paid >= total,
  };
}

/** Bagi rata tanpa pecahan: selisih pembulatan masuk ke orang pertama. */
export function splitEvenly(amount: number, people: number): number[] {
  const n = Math.max(1, Math.floor(people));
  const each = Math.floor(amount / n);
  return Array.from({ length: n }, (_, i) =>
    i === 0 ? amount - each * (n - 1) : each,
  );
}

/** Bagian tagihan untuk menu tertentu, termasuk potongan dan pajaknya secara sebanding. */
export const shareOf = (due: number, subtotal: number, selected: number) =>
  subtotal <= 0 ? 0 : Math.round((due * selected) / subtotal);

/** Pecahan uang yang wajar diserahkan pelanggan untuk jumlah ini. */
export function cashSuggestions(amount: number): number[] {
  if (amount <= 0) return [];
  const rounded = [5000, 10_000, 20_000, 50_000, 100_000].map(
    (n) => Math.ceil(amount / n) * n,
  );
  return [...new Set([amount, ...rounded])].sort((a, b) => a - b).slice(0, 5);
}
