import { inRange, type Range } from './report';

/** Seberapa cepat barang habis, dihitung dari penjualan beberapa hari terakhir. */
export interface RestockRow {
  id: string;
  name: string;
  unit: string;
  stock: number;
  /** Rata-rata terjual per hari. */
  daily: number;
  /** Perkiraan hari sampai habis. Null bila belum ada penjualan. */
  daysLeft: number | null;
  /** Jumlah yang perlu dibeli supaya cukup untuk lama yang dipilih. */
  need: number;
  cost: number;
  urgency: Urgency;
}
export type Urgency = 'habis' | 'segera' | 'aman';

interface StockItem {
  id?: string | number;
  name: string;
  unit?: string;
  stock: number;
  hpp?: number;
  trackStock?: boolean;
}
interface SoldItem {
  productId: string | number;
  quantity: number;
}

/** Kurang dari ini berarti belanja berikutnya harus sudah dipikirkan. */
export const SOON_DAYS = 3;
export const COVER_CHOICES = [3, 7, 14, 30] as const;

/**
 * Hari yang dipakai sebagai pembagi. Toko yang baru mulai mencatat penjualan tidak dibagi
 * dengan hari sebelum ia buka, karena hasilnya akan terlalu kecil.
 */
export function activeDays(
  dates: (string | Date)[],
  range: Range,
  days: number,
): number {
  const inside = dates.filter((date) => inRange(date, range));
  if (!inside.length) return days;
  const first = Math.min(...inside.map((date) => new Date(date).getTime()));
  const end = new Date(`${range.to}T23:59:59+07:00`).getTime();
  return Math.min(days, Math.max(1, Math.ceil((end - first) / 86_400_000)));
}

const urgencyOf = (stock: number, daysLeft: number | null): Urgency => {
  if (stock <= 0) return 'habis';
  return daysLeft !== null && daysLeft <= SOON_DAYS ? 'segera' : 'aman';
};

const ORDER: Record<Urgency, number> = { habis: 0, segera: 1, aman: 2 };

export function restockList(
  products: StockItem[],
  sold: SoldItem[],
  days: number,
  cover: number,
  minimum: (productId: string) => number = () => 0,
): RestockRow[] {
  const totals = new Map<string, number>();
  for (const item of sold) {
    const id = String(item.productId);
    totals.set(id, (totals.get(id) ?? 0) + item.quantity);
  }
  return products
    .filter((product) => product.trackStock !== false)
    .map((product) => {
      const id = String(product.id);
      const stock = Number(product.stock) || 0;
      const daily = (totals.get(id) ?? 0) / Math.max(1, days);
      const daysLeft = daily
        ? Math.floor((Math.max(0, stock) / daily) * 10) / 10
        : null;
      // Batas stok yang dipasang pemilik tetap dijaga walau barangnya jarang terjual.
      const target = Math.max(Math.ceil(daily * cover), minimum(id));
      const need = Math.max(0, target - Math.max(0, stock));
      return {
        id,
        name: product.name,
        unit: product.unit?.trim() || 'pcs',
        stock,
        daily: Math.round(daily * 10) / 10,
        daysLeft,
        need,
        cost: need * (Number(product.hpp) || 0),
        urgency: urgencyOf(stock, daysLeft),
      };
    })
    .sort(
      (a, b) =>
        ORDER[a.urgency] - ORDER[b.urgency] ||
        (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
}

export const daysLeftText = (row: RestockRow): string => {
  if (row.stock <= 0) return 'Sudah habis';
  if (row.daysLeft === null) return 'Belum ada penjualan';
  if (row.daysLeft < 1) return 'Habis hari ini';
  return `Cukup ${Math.floor(row.daysLeft)} hari`;
};

/** Daftar belanja siap kirim ke supplier atau ke orang yang belanja. */
export function shoppingText(
  place: string,
  rows: { name: string; unit: string; quantity: number }[],
  date: string,
): string {
  return [
    `*Daftar belanja ${place}*`,
    date,
    '',
    ...rows
      .filter((row) => row.quantity > 0)
      .map(
        (row, index) =>
          `${index + 1}. ${row.name}: ${row.quantity.toLocaleString('id-ID')} ${row.unit}`,
      ),
  ].join('\n');
}
