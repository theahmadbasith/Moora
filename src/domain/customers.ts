export interface CustomerOrder { id?: string | number; status: string; total: number; date: string | Date; customerName?: string; whatsapp?: string | null; receiptNumber?: string }
export interface Customer<T extends CustomerOrder = CustomerOrder> { key: string; name: string; phone: string; spent: number; last: string | Date; orders: T[] }

/** 0812, 812, +62 812, dan 62812 adalah nomor yang sama. Nomor dengan tanda tambah dipakai apa adanya. */
export const phoneKey = (phone?: string | null) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return phone?.trim().startsWith('+') ? digits : digits.replace(/^0/, '62').replace(/^8/, '628');
};
export const validPhone = (phone: string) => /^\d{10,15}$/.test(phoneKey(phone));

/** Nomor WhatsApp membedakan orang yang namanya sama. Tanpa nomor, nama dipakai apa adanya. */
export function customersOf<T extends CustomerOrder>(orders: T[]): Customer<T>[] {
  const map = new Map<string, Customer<T>>();
  for (const o of orders) {
    const name = o.customerName?.trim();
    const phone = phoneKey(o.whatsapp);
    if (o.status !== 'lunas' || (!name && !phone)) continue;
    const key = phone || name!.toLowerCase();
    const row = map.get(key) ?? { key, name: name || phone, phone, spent: 0, last: o.date, orders: [] };
    row.spent += o.total; row.orders.push(o);
    if (new Date(o.date) > new Date(row.last)) { row.last = o.date; if (name) row.name = name; }
    map.set(key, row);
  }
  for (const c of map.values()) c.orders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return [...map.values()].sort((a, b) => b.spent - a.spent);
}
