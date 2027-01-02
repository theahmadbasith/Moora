import type { Transaction } from '@/hooks/db-hooks';
import type { Range } from './report';

/**
 * Penjualan dari aplikasi kasir sebelumnya. Satu dokumen memuat semua transaksi satu outlet dalam
 * satu hari, jadi laporan sebulan membaca puluhan dokumen, bukan belasan ribu.
 */
export interface ArchiveDoc {
  outlet_id: string;
  date: string;
  /** Cara bayar di Moora yang dipakai semua transaksi hari itu. */
  method_id: string;
  method_name: string;
  cashiers: string[];
  /** Menu yang terjual hari itu: id produk, nama, harga, dan modal. */
  goods: string;
  /** Daftar `ArchivedOrder` dalam JSON, karena Firestore tidak menerima larik di dalam larik. */
  orders: string;
}
export type ArchivedGood = [
  id: string,
  name: string,
  price: number,
  hpp: number,
];
export type ArchivedOrder = [
  receipt: string,
  /** Jam setempat, `HH:MM:SS`. */
  time: string,
  /** Urutan di `cashiers`. */
  cashier: number,
  /** Urutan di `goods` dan jumlahnya. */
  items: [good: number, quantity: number][],
];
export type ArchivedSale = Transaction & { archived: true };

/** Transaksi utuh seperti yang dipakai semua laporan. */
export function expandArchive(doc: ArchiveDoc): ArchivedSale[] {
  const goods = JSON.parse(doc.goods) as ArchivedGood[];
  return (JSON.parse(doc.orders) as ArchivedOrder[]).map(
    ([receipt, time, cashier, lines]) => {
      let total = 0;
      let cost = 0;
      const items = lines.map(([index, quantity]) => {
        const [productId, productName, price, hpp] = goods[index];
        total += price * quantity;
        cost += hpp * quantity;
        return {
          productId,
          productName,
          quantity,
          price,
          hpp,
          discountType: null,
          discountValue: 0,
          discountAmount: 0,
          subtotal: price * quantity,
        };
      });
      const date = new Date(`${doc.date}T${time}+07:00`).toISOString();
      return {
        id: `arsip-${doc.outlet_id}-${receipt}`,
        archived: true,
        receiptNumber: receipt,
        outletId: doc.outlet_id,
        date,
        openedAt: date,
        closedAt: date,
        status: 'lunas',
        cashierName: doc.cashiers[cashier],
        subtotal: total,
        total,
        profit: total - cost,
        discountType: null,
        discountValue: 0,
        discountAmount: 0,
        paymentMethodId: doc.method_id,
        paymentMethodName: doc.method_name,
        paymentAmount: total,
        change: 0,
        items,
      };
    },
  );
}

/** Bulan `YYYY-MM` yang perlu dibuka dari arsip sebuah outlet untuk satu periode. */
export function archiveMonths(
  range: Range,
  from?: string | null,
  until?: string | null,
): string[] {
  if (!from || !until) return [];
  const first = (range.from > from ? range.from : from).slice(0, 7);
  const last = (range.to < until ? range.to : until).slice(0, 7);
  if (range.from > until || range.to < from) return [];
  const months: string[] = [];
  let [year, month] = first.split('-').map(Number);
  for (let key = first; key <= last;) {
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    key = `${year}-${String(month).padStart(2, '0')}`;
  }
  return months;
}
