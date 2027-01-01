/**
 * Stok opname: hasil hitung fisik dibandingkan dengan stok sistem saat barang itu
 * dihitung. Yang dikirim ke stok adalah selisihnya, jadi penjualan yang terjadi
 * setelah barang dihitung tidak hilang.
 */
export interface OpnameCount {
  productId: string;
  counted: number;
  system: number;
  at: string;
  by: string;
}
export interface OpnameLine {
  productId: string;
  productName: string;
  unit: string;
  hpp: number;
  system: number;
  counted: number | null;
}

export const lineGap = (l: Pick<OpnameLine, 'counted' | 'system'>) =>
  l.counted === null ? 0 : l.counted - l.system;

export function opnameLines(
  products: {
    id?: string | number;
    name: string;
    unit?: string;
    hpp?: number;
    stock?: number;
  }[],
  counts: OpnameCount[],
): OpnameLine[] {
  const done = new Map(counts.map((c) => [String(c.productId), c]));
  return products.map((p) => {
    const c = done.get(String(p.id));
    return {
      productId: String(p.id),
      productName: p.name,
      unit: p.unit || 'pcs',
      hpp: Number(p.hpp) || 0,
      system: c ? c.system : Number(p.stock) || 0,
      counted: c ? c.counted : null,
    };
  });
}

export function opnameSummary(lines: OpnameLine[]) {
  const counted = lines.filter((l) => l.counted !== null);
  const gaps = counted.filter((l) => lineGap(l) !== 0);
  const value = (rows: OpnameLine[]) =>
    rows.reduce((n, l) => n + Math.abs(lineGap(l)) * l.hpp, 0);
  const less = gaps.filter((l) => lineGap(l) < 0);
  const more = gaps.filter((l) => lineGap(l) > 0);
  return {
    total: lines.length,
    counted: counted.length,
    matched: counted.length - gaps.length,
    less: less.length,
    more: more.length,
    lossValue: value(less),
    gainValue: value(more),
  };
}
