import { receivedByMethod, type Sale } from './sales';

export interface CashMove {
  id: string;
  type: 'in' | 'out';
  amount: number;
  note: string;
  at: string;
  by: string;
}
export interface ShiftPeriod {
  openingCash: number;
  openedAt: string;
  closedAt?: string;
  cashMoves?: CashMove[];
}
export const DENOMINATIONS = [
  100_000, 50_000, 20_000, 10_000, 5000, 2000, 1000, 500, 200, 100,
] as const;
export const countCash = (pieces: Record<number, number>) =>
  DENOMINATIONS.reduce((n, d) => n + d * (pieces[d] || 0), 0);

export interface ShiftSummary {
  sales: number;
  count: number;
  average: number;
  discount: number;
  tax: number;
  items: number;
  methods: {
    id: string;
    name: string;
    amount: number;
    count: number;
    cash: boolean;
  }[];
  channels: { id: string; amount: number; count: number }[];
  voids: number;
  voidTotal: number;
  unpaid: number;
  unpaidTotal: number;
  cashSales: number;
  cashIn: number;
  cashOut: number;
  /** Uang laci yang dikembalikan karena transaksi dari shift sebelumnya dibatalkan. */
  cashRefunds?: number;
  expected: number;
  products: { name: string; quantity: number; amount: number }[];
}

type ShiftSale = Sale & {
  items?: {
    productName?: string;
    quantity: number;
    subtotal: number;
    discountAmount?: number;
  }[];
  channel?: string | null;
  taxAmount?: number;
  voidedAt?: string;
};

/** Uang dihitung dari waktu diterimanya, jadi bill lama yang dibayar di shift ini ikut terhitung. */
export function summarizeShift(
  shift: ShiftPeriod,
  orders: ShiftSale[],
  isCash: (id: string) => boolean,
  methodName: (id: string) => string | undefined,
): ShiftSummary {
  const from = new Date(shift.openedAt).getTime();
  const to = shift.closedAt ? new Date(shift.closedAt).getTime() : Infinity;
  const inside = (at?: string | Date) => {
    const t = at ? new Date(at).getTime() : NaN;
    return t >= from && t <= to;
  };
  const methods = new Map<string, ShiftSummary['methods'][number]>();
  const channels = new Map<string, ShiftSummary['channels'][number]>();
  const products = new Map<string, ShiftSummary['products'][number]>();
  let [sales, count, discount, tax, items, cashSales] = [0, 0, 0, 0, 0, 0];
  let cashRefunds = 0;

  for (const o of orders) {
    if (o.status === 'batal') {
      if (!o.payments?.length || !o.voidedAt || !inside(o.voidedAt)) continue;
      for (const p of receivedByMethod(o, isCash)) {
        const at = new Date(p.at ?? o.closedAt ?? o.date).getTime();
        if (at < from && isCash(p.id)) cashRefunds += p.amount;
      }
      continue;
    }
    for (const p of receivedByMethod(o, isCash)) {
      if (!p.amount || !inside(p.at ?? o.closedAt ?? o.date)) continue;
      const row = methods.get(p.id) ?? {
        id: p.id,
        name: methodName(p.id) ?? p.name ?? 'Lainnya',
        amount: 0,
        count: 0,
        cash: isCash(p.id),
      };
      row.amount += p.amount;
      row.count++;
      methods.set(p.id, row);
      if (row.cash) cashSales += p.amount;
    }
    if (o.status !== 'lunas' || !inside(o.closedAt ?? o.date)) continue;
    sales += o.total;
    count++;
    discount += Number(o.discountAmount) || 0;
    tax += Number(o.taxAmount) || 0;
    if (o.channel) {
      const row = channels.get(o.channel) ?? {
        id: o.channel,
        amount: 0,
        count: 0,
      };
      row.amount += o.total;
      row.count++;
      channels.set(o.channel, row);
    }
    for (const i of o.items ?? []) {
      const name = i.productName ?? '-';
      const row = products.get(name) ?? { name, quantity: 0, amount: 0 };
      row.quantity += i.quantity;
      row.amount += i.subtotal;
      items += i.quantity;
      discount += Number(i.discountAmount) || 0;
      products.set(name, row);
    }
  }
  const voids = orders.filter(
    (o) => o.status === 'batal' && inside(o.voidedAt ?? o.date),
  );
  const unpaid = orders.filter((o) => o.status === 'belum lunas');
  const moved = (type: CashMove['type']) =>
    (shift.cashMoves ?? [])
      .filter((m) => m.type === type)
      .reduce((n, m) => n + m.amount, 0);
  const [cashIn, cashOut] = [moved('in'), moved('out')];
  return {
    sales,
    count,
    average: count ? Math.round(sales / count) : 0,
    discount,
    tax,
    items,
    methods: [...methods.values()].sort((a, b) => b.amount - a.amount),
    channels: [...channels.values()].sort((a, b) => b.amount - a.amount),
    voids: voids.length,
    voidTotal: voids.reduce((n, o) => n + o.total, 0),
    unpaid: unpaid.length,
    unpaidTotal: unpaid.reduce((n, o) => n + o.total, 0),
    cashSales,
    cashIn,
    cashOut,
    cashRefunds,
    expected: shift.openingCash + cashSales + cashIn - cashOut - cashRefunds,
    products: [...products.values()].sort(
      (a, b) => b.quantity - a.quantity || b.amount - a.amount,
    ),
  };
}
