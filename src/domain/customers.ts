export interface CustomerOrder {
  id?: string | number;
  status: string;
  total: number;
  date: string | Date;
  customerName?: string;
  whatsapp?: string | null;
  receiptNumber?: string;
}
export interface Customer<T extends CustomerOrder = CustomerOrder> {
  key: string;
  name: string;
  phone: string;
  spent: number;
  last: string | Date;
  orders: T[];
}

/** 0812, 812, +62 812, dan 62812 adalah nomor yang sama. Nomor dengan tanda tambah dipakai apa adanya. */
export const phoneKey = (phone?: string | null) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return phone?.trim().startsWith('+')
    ? digits
    : digits.replace(/^0/, '62').replace(/^8/, '628');
};
export const validPhone = (phone: string) =>
  /^\d{10,15}$/.test(phoneKey(phone));

/** Nomor WhatsApp membedakan orang yang namanya sama. Tanpa nomor, nama dipakai apa adanya. */
export function customersOf<T extends CustomerOrder>(
  orders: T[],
): Customer<T>[] {
  const map = new Map<string, Customer<T>>();
  for (const o of orders) {
    const name = o.customerName?.trim();
    const phone = phoneKey(o.whatsapp);
    if (o.status !== 'lunas' || (!name && !phone)) continue;
    const key = phone || name!.toLowerCase();
    const row = map.get(key) ?? {
      key,
      name: name || phone,
      phone,
      spent: 0,
      last: o.date,
      orders: [],
    };
    row.spent += o.total;
    row.orders.push(o);
    if (new Date(o.date) > new Date(row.last)) {
      row.last = o.date;
      if (name) row.name = name;
    }
    map.set(key, row);
  }
  for (const c of map.values())
    c.orders.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  return [...map.values()].sort((a, b) => b.spent - a.spent);
}

export type CustomerGroup = 'semua' | 'langganan' | 'baru' | 'lama';
const DAY = 86_400_000;
/** Langganan datang tiga kali atau lebih. "Lama tidak datang" dihitung setelah 30 hari. */
export const LOYAL_VISITS = 3;
export const AWAY_DAYS = 30;

export function inGroup(
  customer: Customer<CustomerOrder>,
  group: CustomerGroup,
  now = Date.now(),
): boolean {
  if (group === 'langganan') return customer.orders.length >= LOYAL_VISITS;
  if (group === 'baru') return customer.orders.length === 1;
  if (group === 'lama')
    return now - new Date(customer.last).getTime() > AWAY_DAYS * DAY;
  return true;
}

export type CustomerSort = 'belanja' | 'sering' | 'terakhir' | 'nama';
const SORTERS: Record<
  CustomerSort,
  (a: Customer<CustomerOrder>, b: Customer<CustomerOrder>) => number
> = {
  belanja: (a, b) => b.spent - a.spent,
  sering: (a, b) => b.orders.length - a.orders.length || b.spent - a.spent,
  terakhir: (a, b) => new Date(b.last).getTime() - new Date(a.last).getTime(),
  nama: (a, b) => a.name.localeCompare(b.name, 'id'),
};
export const sortCustomers = <T extends CustomerOrder>(
  list: Customer<T>[],
  by: CustomerSort,
): Customer<T>[] => [...list].sort(SORTERS[by]);

/** Jumlah menu yang dipesan, terbanyak lebih dulu. */
export function favouriteItems(
  rows: { productName: string; quantity: number }[],
  limit = 5,
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows)
    counts.set(
      row.productName,
      (counts.get(row.productName) ?? 0) + (Number(row.quantity) || 0),
    );
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'))
    .slice(0, limit);
}
