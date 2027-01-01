import type { PaymentMethod } from '@/hooks/db-hooks';

/** Dipakai bila toko belum mengatur metode apa pun, supaya kasir tetap bisa menerima uang. */
export const CASH: PaymentMethod = {
  id: 'tunai',
  name: 'Tunai',
  category: 'tunai',
  isDefault: true,
};

export const isCashMethod = (method?: PaymentMethod): boolean =>
  /tunai|cash/i.test(`${method?.category ?? ''}`);

export function cashLookup(methods: PaymentMethod[]): (id: string) => boolean {
  const cash = new Set([
    String(CASH.id),
    ...methods.filter(isCashMethod).map((m) => String(m.id)),
  ]);
  return (id) => cash.has(id);
}

interface Paid {
  payments?: { methodId?: string | number; methodName?: string }[];
  paymentMethodId?: string | number | null;
}
/** Nama metode untuk struk dan laporan, misalnya "Tunai + QRIS". */
export function paymentNames(order: Paid, methods: PaymentMethod[]): string {
  const name = (id?: string | number | null) =>
    methods.find((m) => String(m.id) === String(id))?.name;
  const names = (order.payments ?? [])
    .map((p) => p.methodName || name(p.methodId))
    .filter(Boolean);
  return names.length
    ? [...new Set(names)].join(' + ')
    : (name(order.paymentMethodId) ?? CASH.name);
}
