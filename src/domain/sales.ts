import { jakartaDate } from './dates';

export interface SaleItem { productId: string | number; productName: string; quantity: number; subtotal: number }
export interface Sale {
  id?: string | number; status: string; total: number; profit: number; date: string | Date; discountAmount?: number;
  outletId?: string | number; cashierName?: string; change?: number; closedAt?: string | Date;
  payments?: { methodId?: string | number; methodName?: string; amount: number }[];
  paymentMethodId?: string | number; paymentAmount?: number;
}
export interface Rank { key: string; label: string; value: number; count: number }

const rank = (map: Map<string, Rank>) => [...map.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
function add(map: Map<string, Rank>, key: string, label: string, value: number, count = 1) {
  const row = map.get(key) ?? { key, label, value: 0, count: 0 };
  row.value += value;
  row.count += count;
  map.set(key, row);
}

/** Uang yang benar-benar diterima per metode: kembalian dikurangkan dari pembayaran tunai. */
export function receivedByMethod(sale: Sale, isCash: (methodId: string) => boolean): { id: string; name?: string; amount: number }[] {
  const rows = (sale.payments?.length ? sale.payments : [{ methodId: sale.paymentMethodId, amount: sale.paymentAmount ?? sale.total }])
    .map(p => ({ id: String(p.methodId ?? ''), name: p.methodName, amount: Number(p.amount) || 0 }));
  let change = Number(sale.change) || 0;
  for (const row of [...rows].reverse()) {
    if (!isCash(row.id) || change <= 0) continue;
    const taken = Math.min(change, row.amount);
    row.amount -= taken;
    change -= taken;
  }
  return rows;
}

export function summarize(sales: Sale[], itemsOf: (id: string) => SaleItem[], ref: {
  categoryOf: (productId: string) => string; methodName: (id: string) => string | undefined; isCash: (id: string) => boolean;
}) {
  const paid = sales.filter(s => s.status === 'lunas');
  const voids = sales.filter(s => s.status === 'batal');
  const [outlets, methods, categories, products, cashiers] = Array.from({ length: 5 }, () => new Map<string, Rank>());
  for (const s of paid) {
    add(outlets, String(s.outletId ?? ''), '', s.total);
    add(cashiers, s.cashierName ?? '', s.cashierName || 'Tanpa nama', s.total);
    for (const p of receivedByMethod(s, ref.isCash)) add(methods, p.id, ref.methodName(p.id) ?? p.name ?? 'Lainnya', p.amount);
    for (const i of itemsOf(String(s.id))) {
      add(products, String(i.productId), i.productName, i.quantity, i.subtotal);
      const category = ref.categoryOf(String(i.productId));
      add(categories, category, category, i.subtotal, i.quantity);
    }
  }
  const total = paid.reduce((n, s) => n + s.total, 0);
  return {
    total, count: paid.length, average: paid.length ? Math.round(total / paid.length) : 0,
    profit: paid.reduce((n, s) => n + (Number(s.profit) || 0), 0),
    discount: paid.reduce((n, s) => n + (Number(s.discountAmount) || 0), 0),
    voids, voidTotal: voids.reduce((n, s) => n + s.total, 0),
    outlets: rank(outlets), methods: rank(methods), categories: rank(categories), products: rank(products), cashiers: rank(cashiers),
  };
}

/** Deret penjualan lengkap, termasuk hari atau jam tanpa penjualan. */
export function salesSeries(sales: Sale[], days: number, now = new Date()): { label: string; total: number; count: number }[] {
  const paid = sales.filter(s => s.status === 'lunas');
  if (days === 1) {
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false });
    const rows = Array.from({ length: 24 }, (_, h) => ({ label: `${String(h).padStart(2, '0')}.00`, total: 0, count: 0 }));
    for (const s of paid) { const r = rows[Number(hour.format(new Date(s.date))) % 24]; r.total += s.total; r.count++; }
    return rows;
  }
  const keys = Array.from({ length: days }, (_, i) => jakartaDate(now.getTime() - (days - 1 - i) * 86_400_000));
  const rows = new Map(keys.map(k => [k, { label: `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`, total: 0, count: 0 }]));
  for (const s of paid) { const r = rows.get(jakartaDate(s.date)); if (r) { r.total += s.total; r.count++; } }
  return [...rows.values()];
}

export function expectedCash(openingCash: number, sales: Sale[], openedAt: string, closedAt: string | undefined, isCash: (id: string) => boolean): number {
  const [from, to] = [new Date(openedAt).getTime(), closedAt ? new Date(closedAt).getTime() : Infinity];
  return sales.filter(s => s.status === 'lunas').reduce((sum, s) => {
    const at = new Date(s.closedAt ?? s.date).getTime();
    if (at < from || at > to) return sum;
    return sum + receivedByMethod(s, isCash).filter(p => isCash(p.id)).reduce((n, p) => n + p.amount, 0);
  }, openingCash);
}
