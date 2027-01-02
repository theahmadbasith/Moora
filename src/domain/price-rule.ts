/** Harga berdasarkan waktu: potongan atau harga khusus pada tanggal, hari, dan jam tertentu. */
export type PriceRuleType = 'percentage' | 'nominal' | 'price';
export type PriceRuleScope = 'all' | 'category' | 'product';

export const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export interface PriceRule {
  id?: string;
  name: string;
  type: PriceRuleType;
  value: number;
  scope: PriceRuleScope;
  targetIds: string[];
  /** Kosong berarti semua outlet. */
  outletIds: string[];
  /** 0 = Minggu. Kosong berarti setiap hari. */
  days: number[];
  /** Tanggal yyyy-mm-dd, kosong berarti tanpa batas. */
  from: string;
  until: string;
  /** Jam HH:MM. Kosong berarti sepanjang hari. Jam tutup lebih kecil berarti lewat tengah malam. */
  start: string;
  end: string;
  isActive: boolean;
}

export interface PricedProduct {
  id?: string | number;
  price: number;
  categoryId?: string | number | null;
  /** Harga sebelum aturan waktu, hanya terisi saat ada aturan yang berlaku. */
  normalPrice?: number;
  priceRule?: string;
}

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function jakarta(now: Date) {
  const part = Object.fromEntries(
    clock.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    time: `${part.hour}:${part.minute}`,
  };
}

const weekday = (date: string): number =>
  new Date(`${date}T00:00:00Z`).getUTCDay();
const dayBefore = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);

const onDate = (rule: PriceRule, date: string): boolean =>
  (!rule.from || date >= rule.from) &&
  (!rule.until || date <= rule.until) &&
  (!rule.days.length || rule.days.includes(weekday(date)));

export function ruleRuns(rule: PriceRule, now: Date): boolean {
  if (!rule.isActive) return false;
  const { date, time } = jakarta(now);
  const { start, end } = rule;
  if (!start || !end || start === end) return onDate(rule, date);
  if (start < end) return time >= start && time < end && onDate(rule, date);
  // Lewat tengah malam: jam dini hari masih milik hari sebelumnya.
  return time >= start
    ? onDate(rule, date)
    : time < end && onDate(rule, dayBefore(date));
}

export const ruleAt = (rule: PriceRule, outletId: string): boolean =>
  !rule.outletIds.length || rule.outletIds.includes(outletId);

const covers = (rule: PriceRule, product: PricedProduct): boolean =>
  rule.scope === 'all' ||
  rule.targetIds.includes(
    String(rule.scope === 'product' ? product.id : product.categoryId),
  );

export function rulePrice(price: number, rule: PriceRule): number {
  const value = Math.max(0, rule.value);
  if (rule.type === 'price') return Math.round(value);
  const cut =
    rule.type === 'percentage' ? (price * Math.min(100, value)) / 100 : value;
  return Math.max(0, Math.round(price - cut));
}

/** Bila beberapa aturan kena produk yang sama, pembeli mendapat harga terendah dan aturannya tidak ditumpuk. */
export function applyPriceRules<T extends PricedProduct>(
  menu: T[],
  rules: PriceRule[],
  outletId: string,
  now: Date,
): T[] {
  const running = rules.filter((r) => ruleAt(r, outletId) && ruleRuns(r, now));
  if (!running.length) return menu;
  return menu.map((product) => {
    const [best] = running
      .filter((rule) => covers(rule, product))
      .map((rule) => ({ rule, price: rulePrice(product.price, rule) }))
      .sort((a, b) => a.price - b.price);
    return best && best.price !== product.price
      ? {
          ...product,
          price: best.price,
          normalPrice: product.price,
          priceRule: best.rule.name,
        }
      : product;
  });
}

export function priceRuleProblem(rule: PriceRule): string | null {
  if (!rule.name.trim()) return 'Isi nama aturan harga.';
  if (rule.value <= 0) return 'Isi nilai potongan atau harganya.';
  if (rule.type === 'percentage' && rule.value > 100)
    return 'Potongan paling besar 100%.';
  if (rule.scope !== 'all' && !rule.targetIds.length)
    return rule.scope === 'product' ? 'Pilih produknya.' : 'Pilih kategorinya.';
  if (rule.type === 'price' && rule.scope === 'all')
    return 'Harga khusus harus untuk produk atau kategori tertentu.';
  if (rule.from && rule.until && rule.from > rule.until)
    return 'Tanggal selesai lebih awal dari tanggal mulai.';
  if (!rule.start !== !rule.end) return 'Isi jam mulai dan jam selesai.';
  if (rule.start && rule.start === rule.end)
    return 'Jam mulai dan jam selesai tidak boleh sama.';
  return null;
}
