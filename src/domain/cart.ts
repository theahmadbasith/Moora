import { markedUp } from './channels';

export interface CartVariant { groupName: string; optionName: string; price: number }
export interface CartProduct { id?: string | number; name: string; price: number; hpp?: number; stock?: number; trackStock?: boolean }
export type DiscountType = 'percentage' | 'nominal';
export interface CartLine<P extends CartProduct = CartProduct> {
  key: string;
  product: P;
  qty: number;
  variants: CartVariant[];
  notes: string;
  discountType: DiscountType | null;
  discountValue: number;
  /** Harga dari bill tersimpan tidak ikut berubah saat harga katalog atau aplikasi berubah. */
  locked?: boolean;
}
export interface DiscountRule { type: DiscountType; value: number; productIds?: (string | number)[] | null }
export interface VoucherLike { code: string; type: string; value: number; isActive?: boolean; validUntil?: unknown; applicableProductIds?: (string | number)[] | null }

const limit = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n)));
const cut = (amount: number, type: DiscountType | null, value: number) =>
  type === 'percentage' ? limit((amount * Math.min(100, value)) / 100, amount) : type === 'nominal' ? limit(value, amount) : 0;

export const linePrice = (line: CartLine, markup = 0) => (line.locked ? line.product.price : markedUp(line.product.price, markup));
export const lineVariants = (line: CartLine, markup = 0): CartVariant[] => (line.locked ? line.variants : line.variants.map(v => ({ ...v, price: markedUp(v.price, markup) })));
export const lineGross = (line: CartLine, markup = 0) => (linePrice(line, markup) + lineVariants(line, markup).reduce((n, v) => n + v.price, 0)) * line.qty;
export const lineDiscount = (line: CartLine, markup = 0) => cut(lineGross(line, markup), line.discountType, line.discountValue);
export const lineTotal = (line: CartLine, markup = 0) => lineGross(line, markup) - lineDiscount(line, markup);

export function orderDiscount(lines: CartLine[], rule: DiscountRule | null, markup = 0): number {
  if (!rule) return 0;
  const only = rule.productIds?.length ? new Set(rule.productIds.map(String)) : null;
  const base = lines.filter(l => !only || only.has(String(l.product.id))).reduce((n, l) => n + lineTotal(l, markup), 0);
  return cut(base, rule.type, rule.value);
}

export interface Totals { subtotal: number; discount: number; net: number; tax: number; total: number; profit: number }
/** Total sebelum biaya pembayaran digital. Laba menghitung varian dan semua potongan. */
export function cartTotals(lines: CartLine[], rule: DiscountRule | null, taxRate = 0, markup = 0): Totals {
  const subtotal = lines.reduce((n, l) => n + lineTotal(l, markup), 0);
  const discount = orderDiscount(lines, rule, markup);
  const net = subtotal - discount;
  const tax = Math.round((net * Math.max(0, taxRate)) / 100);
  const cost = lines.reduce((n, l) => n + (Number(l.product.hpp) || 0) * l.qty, 0);
  return { subtotal, discount, net, tax, total: net + tax, profit: net - cost };
}

/** Alasan voucher tidak bisa dipakai, atau null bila boleh. */
export function voucherProblem(voucher: VoucherLike | undefined, lines: CartLine[], now = Date.now()): string | null {
  if (!voucher) return 'Kode voucher tidak ditemukan.';
  if (voucher.isActive === false) return 'Voucher ini sedang tidak aktif.';
  if (voucherExpired(voucher, now)) return 'Masa berlaku voucher sudah habis.';
  const ids = voucher.applicableProductIds;
  if (ids?.length && !lines.some(l => ids.map(String).includes(String(l.product.id)))) return 'Voucher ini tidak berlaku untuk menu di keranjang.';
  return null;
}
export function voucherUntil(voucher: VoucherLike): Date | null {
  const until = (voucher.validUntil as { toDate?: () => Date } | null)?.toDate?.() ?? voucher.validUntil;
  const date = until ? new Date(until as string) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}
export const voucherExpired = (voucher: VoucherLike, now = Date.now()): boolean => (voucherUntil(voucher)?.getTime() ?? Infinity) < now;
export const voucherRule = (v: VoucherLike): DiscountRule => ({ type: v.type === 'percentage' ? 'percentage' : 'nominal', value: Number(v.value) || 0, productIds: v.applicableProductIds });

const sameVariants = (a: CartVariant[], b: CartVariant[]) => {
  const key = (rows: CartVariant[]) => rows.map(v => `${v.groupName}|${v.optionName}`).sort().join(';');
  return key(a) === key(b);
};
/** Menu, varian, dan catatan yang sama digabung menjadi satu baris. */
export function addLine<P extends CartProduct>(lines: CartLine<P>[], next: CartLine<P>): CartLine<P>[] {
  const at = lines.findIndex(l => !l.locked && !next.locked && String(l.product.id) === String(next.product.id) && l.notes === next.notes
    && l.discountType === next.discountType && l.discountValue === next.discountValue && sameVariants(l.variants, next.variants));
  return at < 0 ? [...lines, next] : lines.map((l, i) => (i === at ? { ...l, qty: l.qty + next.qty } : l));
}

export const qtyOf = (lines: CartLine[], productId: string | number) => lines.filter(l => String(l.product.id) === String(productId)).reduce((n, l) => n + l.qty, 0);
