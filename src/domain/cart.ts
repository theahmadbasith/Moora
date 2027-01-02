import {
  extraPrice,
  menuPrice,
  NORMAL_PRICES,
  type PriceList,
} from './channels';

export interface CartVariant {
  groupName: string;
  optionName: string;
  price: number;
}
export interface CartProduct {
  id?: string | number;
  name: string;
  price: number;
  hpp?: number;
  stock?: number;
  trackStock?: boolean;
}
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
export interface DiscountRule {
  type: DiscountType;
  value: number;
  productIds?: (string | number)[] | null;
  /** Belanja paling sedikit supaya potongan berlaku. */ minSpend?: number;
  /** Batas potongan untuk voucher persen. */ maxDiscount?: number;
}
export interface VoucherLike {
  code: string;
  type: string;
  value: number;
  isActive?: boolean;
  validFrom?: unknown;
  validUntil?: unknown;
  applicableProductIds?: (string | number)[] | null;
  minSpend?: number | null;
  maxDiscount?: number | null;
}

const limit = (n: number, max: number) =>
  Math.min(max, Math.max(0, Math.round(n)));
const cut = (amount: number, type: DiscountType | null, value: number) =>
  type === 'percentage'
    ? limit((amount * Math.min(100, value)) / 100, amount)
    : type === 'nominal'
      ? limit(value, amount)
      : 0;

export const linePrice = (line: CartLine, prices: PriceList = NORMAL_PRICES) =>
  line.locked ? line.product.price : menuPrice(line.product, prices);
export const lineVariants = (
  line: CartLine,
  prices: PriceList = NORMAL_PRICES,
): CartVariant[] =>
  line.locked
    ? line.variants
    : line.variants.map((v) => ({
        ...v,
        price: extraPrice(line.product.id, v, prices),
      }));
export const lineGross = (line: CartLine, prices: PriceList = NORMAL_PRICES) =>
  (linePrice(line, prices) +
    lineVariants(line, prices).reduce((n, v) => n + v.price, 0)) *
  line.qty;
export const lineDiscount = (
  line: CartLine,
  prices: PriceList = NORMAL_PRICES,
) => cut(lineGross(line, prices), line.discountType, line.discountValue);
export const lineTotal = (line: CartLine, prices: PriceList = NORMAL_PRICES) =>
  lineGross(line, prices) - lineDiscount(line, prices);

export function orderDiscount(
  lines: CartLine[],
  rule: DiscountRule | null,
  prices: PriceList = NORMAL_PRICES,
): number {
  if (!rule) return 0;
  const only = rule.productIds?.length
    ? new Set(rule.productIds.map(String))
    : null;
  const base = lines
    .filter((l) => !only || only.has(String(l.product.id)))
    .reduce((n, l) => n + lineTotal(l, prices), 0);
  const spent = rule.minSpend
    ? lines.reduce((n, l) => n + lineTotal(l, prices), 0)
    : 0;
  if (rule.minSpend && spent < rule.minSpend) return 0;
  const amount = cut(base, rule.type, rule.value);
  return rule.maxDiscount ? Math.min(amount, rule.maxDiscount) : amount;
}

export interface Totals {
  subtotal: number;
  discount: number;
  net: number;
  tax: number;
  total: number;
  profit: number;
}
/** Total sebelum biaya pembayaran digital. Laba menghitung varian dan semua potongan. */
export function cartTotals(
  lines: CartLine[],
  rule: DiscountRule | null,
  taxRate = 0,
  prices: PriceList = NORMAL_PRICES,
): Totals {
  const subtotal = lines.reduce((n, l) => n + lineTotal(l, prices), 0);
  const discount = orderDiscount(lines, rule, prices);
  const net = subtotal - discount;
  const tax = Math.round((net * Math.max(0, taxRate)) / 100);
  const cost = lines.reduce(
    (n, l) => n + (Number(l.product.hpp) || 0) * l.qty,
    0,
  );
  return { subtotal, discount, net, tax, total: net + tax, profit: net - cost };
}

/** Alasan voucher tidak bisa dipakai, atau null bila boleh. */
export function voucherProblem(
  voucher: VoucherLike | undefined,
  lines: CartLine[],
  now = Date.now(),
  prices: PriceList = NORMAL_PRICES,
): string | null {
  if (!voucher) return 'Kode voucher tidak ditemukan.';
  if (voucher.isActive === false) return 'Voucher ini sedang tidak aktif.';
  if (voucherExpired(voucher, now)) return 'Masa berlaku voucher sudah habis.';
  if (voucherWaiting(voucher, now)) return 'Voucher ini belum mulai berlaku.';
  const ids = voucher.applicableProductIds;
  if (
    ids?.length &&
    !lines.some((l) => ids.map(String).includes(String(l.product.id)))
  )
    return 'Voucher ini tidak berlaku untuk menu di keranjang.';
  const spent = lines.reduce((n, l) => n + lineTotal(l, prices), 0);
  if (voucher.minSpend && spent < voucher.minSpend)
    return `Belanja minimal Rp ${voucher.minSpend.toLocaleString('id-ID')} untuk memakai voucher ini.`;
  return null;
}
/** Tanggal dari Firestore bisa berupa Timestamp, teks ISO, atau Date. */
function dateOf(value: unknown): Date | null {
  const raw = (value as { toDate?: () => Date } | null)?.toDate?.() ?? value;
  const date = raw ? new Date(raw as string) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}
export const voucherUntil = (voucher: VoucherLike): Date | null =>
  dateOf(voucher.validUntil);
export const voucherFrom = (voucher: VoucherLike): Date | null =>
  dateOf(voucher.validFrom);
export const voucherWaiting = (
  voucher: VoucherLike,
  now = Date.now(),
): boolean => (voucherFrom(voucher)?.getTime() ?? 0) > now;
export const voucherExpired = (
  voucher: VoucherLike,
  now = Date.now(),
): boolean => (voucherUntil(voucher)?.getTime() ?? Infinity) < now;
export const voucherRule = (v: VoucherLike): DiscountRule => ({
  type: v.type === 'percentage' ? 'percentage' : 'nominal',
  value: Number(v.value) || 0,
  productIds: v.applicableProductIds,
  ...(v.minSpend ? { minSpend: Number(v.minSpend) } : {}),
  ...(v.type === 'percentage' && v.maxDiscount
    ? { maxDiscount: Number(v.maxDiscount) }
    : {}),
});

const sameVariants = (a: CartVariant[], b: CartVariant[]) => {
  const key = (rows: CartVariant[]) =>
    rows
      .map((v) => `${v.groupName}|${v.optionName}`)
      .sort()
      .join(';');
  return key(a) === key(b);
};
/** Menu, varian, dan catatan yang sama digabung menjadi satu baris. */
export function addLine<P extends CartProduct>(
  lines: CartLine<P>[],
  next: CartLine<P>,
): CartLine<P>[] {
  const at = lines.findIndex(
    (l) =>
      !l.locked &&
      !next.locked &&
      String(l.product.id) === String(next.product.id) &&
      l.notes === next.notes &&
      l.discountType === next.discountType &&
      l.discountValue === next.discountValue &&
      sameVariants(l.variants, next.variants),
  );
  return at < 0
    ? [...lines, next]
    : lines.map((l, i) => (i === at ? { ...l, qty: l.qty + next.qty } : l));
}

interface MenuOption {
  name: string;
  price: number;
}
/** Keranjang yang belum disimpan mengikuti harga menu sekarang. Mengembalikan daftar yang sama bila tidak ada yang berubah. */
export function refreshLines<
  P extends CartProduct & {
    normalPrice?: number;
    variants?: { name: string; options: MenuOption[] }[];
  },
>(lines: CartLine<P>[], menu: P[]): CartLine<P>[] {
  const current = new Map(menu.map((p) => [String(p.id), p]));
  let changed = false;
  const next = lines.map((line) => {
    const product = current.get(String(line.product.id));
    if (line.locked || !product) return line;
    const variants = line.variants.map((v) => {
      const option = product.variants
        ?.find((g) => g.name === v.groupName)
        ?.options.find((o) => o.name === v.optionName);
      const price = option ? Number(option.price) || 0 : v.price;
      return price === v.price ? v : { ...v, price };
    });
    if (
      product.price === line.product.price &&
      product.normalPrice === line.product.normalPrice &&
      (product.hpp ?? 0) === (line.product.hpp ?? 0) &&
      variants.every((v, i) => v === line.variants[i])
    )
      return line;
    changed = true;
    return { ...line, product, variants };
  });
  return changed ? next : lines;
}

export const qtyOf = (lines: CartLine[], productId: string | number) =>
  lines
    .filter((l) => String(l.product.id) === String(productId))
    .reduce((n, l) => n + l.qty, 0);
