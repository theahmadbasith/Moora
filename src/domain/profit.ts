/** Perjalanan uang dari penjualan sampai laba, dan perbandingannya dengan pengeluaran dari hari ke hari. */
import type { ReportDoc } from './report';
import { chartOf, type ChartData, type Sale } from './sales';

export interface ProfitStep {
  label: string;
  /** Negatif untuk potongan. */
  value: number;
  /** Batas batangnya pada skala uang. */
  from: number;
  to: number;
  /** Jumlah antara atau hasil akhir, bukan potongan. */
  total?: boolean;
}

const factOf = (doc: ReportDoc, label: string): number =>
  doc.facts.find((fact) => fact.label === label)?.value ?? 0;

/** Langkah yang nilainya nol tidak ditampilkan. Kosong bila belum ada uang yang bergerak. */
export function profitSteps(doc: ReportDoc): ProfitStep[] {
  const gross = factOf(doc, 'Harga menu');
  const discount = factOf(doc, 'Diskon');
  const costs: [string, number][] = [
    ['Diskon', discount],
    ['Harga modal', gross - discount - factOf(doc, 'Laba kotor')],
    ['Komisi ojek online', factOf(doc, 'Komisi ojek online')],
    ['Pengeluaran', factOf(doc, 'Pengeluaran')],
  ];
  if (!gross && !costs.some(([, value]) => value)) return [];
  const steps: ProfitStep[] = [
    { label: 'Harga menu', value: gross, from: 0, to: gross, total: true },
  ];
  let level = gross;
  for (const [label, value] of costs) {
    if (!value) continue;
    steps.push({ label, value: -value, from: level - value, to: level });
    level -= value;
  }
  steps.push({
    label: 'Laba bersih',
    value: level,
    from: Math.min(0, level),
    to: Math.max(0, level),
    total: true,
  });
  return steps;
}

interface Spending {
  amount: number;
  date: string | Date;
}

/** Penjualan dan pengeluaran pada sumbu yang sama. Null bila tidak ada pengeluaran untuk dibandingkan. */
export function cashflowChart(
  sales: Sale[],
  spending: Spending[],
  days: number,
  end: Date,
): ChartData | null {
  const rows = [
    ...sales
      .filter((sale) => sale.status === 'lunas')
      .map((sale) => ({
        name: 'Penjualan',
        date: sale.date,
        value: sale.total,
      })),
    ...spending.map((row) => ({
      name: 'Pengeluaran',
      date: row.date,
      value: Number(row.amount) || 0,
    })),
  ];
  const chart = chartOf(
    'Penjualan dan pengeluaran',
    rows,
    ['Penjualan', 'Pengeluaran'],
    (row) => row,
    days,
    end,
  );
  return chart.series[1].values.some(Boolean)
    ? { ...chart, money: true }
    : null;
}
