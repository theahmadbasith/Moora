import { jakartaDate } from './dates';

export interface StockLine {
  productId: string | number;
  quantity: number;
  trackStock?: boolean;
}

function totals(lines: StockLine[]): Map<string, number> {
  const sum = new Map<string, number>();
  for (const line of lines) {
    if (line.trackStock === false) continue;
    const id = String(line.productId);
    sum.set(id, (sum.get(id) ?? 0) + line.quantity);
  }
  return sum;
}

/**
 * Perubahan stok dari pesanan lama ke pesanan baru. Negatif berarti stok berkurang.
 * Baris dijumlah per produk, karena satu produk bisa muncul dengan beberapa varian.
 */
export function stockDeltas(
  before: StockLine[],
  after: StockLine[],
): Map<string, number> {
  const old = totals(before);
  const next = totals(after);
  const deltas = new Map<string, number>();
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const delta = (old.get(id) ?? 0) - (next.get(id) ?? 0);
    if (delta !== 0) deltas.set(id, delta);
  }
  return deltas;
}

/** Contoh: TW1-261230-A7F3-0042. Unik tanpa koneksi karena memuat kode perangkat. */
export function buildReceiptNumber(p: {
  outletCode: string;
  deviceCode: string;
  sequence: number;
  at?: Date;
}): string {
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const day = jakartaDate(p.at ?? new Date())
    .replace(/-/g, '')
    .slice(2);
  return [
    clean(p.outletCode) || 'MOORA',
    day,
    clean(p.deviceCode),
    String(p.sequence).padStart(4, '0'),
  ].join('-');
}
