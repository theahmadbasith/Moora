/** Stok opname: hasil hitung fisik dibandingkan dengan stok di sistem. */
export interface OpnameLine { productId: string; productName: string; unit: string; hpp: number; systemStock: number; counted: number | null; reason?: string }

export const lineGap = (l: OpnameLine) => (l.counted === null ? 0 : l.counted - l.systemStock);

export function opnameSummary(lines: OpnameLine[]) {
  const counted = lines.filter(l => l.counted !== null);
  const gaps = counted.filter(l => lineGap(l) !== 0);
  const value = (rows: OpnameLine[]) => rows.reduce((n, l) => n + Math.abs(lineGap(l)) * l.hpp, 0);
  const less = gaps.filter(l => lineGap(l) < 0);
  const more = gaps.filter(l => lineGap(l) > 0);
  return { total: lines.length, counted: counted.length, matched: counted.length - gaps.length, less: less.length, more: more.length, lossValue: value(less), gainValue: value(more) };
}
