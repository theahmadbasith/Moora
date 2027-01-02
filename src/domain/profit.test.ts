import { describe, expect, it } from 'vitest';
import { cashflowChart, profitSteps } from './profit';
import type { ReportDoc } from './report';

const doc = (facts: Record<string, number>): ReportDoc => ({
  title: '',
  place: '',
  from: '',
  to: '',
  tables: [],
  facts: Object.entries(facts).map(([label, value]) => ({ label, value })),
});

describe('dari penjualan menjadi laba', () => {
  const steps = profitSteps(
    doc({
      'Harga menu': 1_000,
      Diskon: 100,
      'Laba kotor': 500,
      'Komisi ojek online': 50,
      Pengeluaran: 200,
    }),
  );
  it('urutannya berakhir di laba bersih yang benar', () => {
    expect(steps.map((step) => [step.label, step.value])).toEqual([
      ['Harga menu', 1_000],
      ['Diskon', -100],
      ['Harga modal', -400],
      ['Komisi ojek online', -50],
      ['Pengeluaran', -200],
      ['Laba bersih', 250],
    ]);
  });
  it('setiap potongan mulai dari sisa sebelumnya', () => {
    for (let i = 2; i < steps.length - 1; i++)
      expect(steps[i].to).toBe(steps[i - 1].from);
  });
  it('rugi digambar di bawah nol', () => {
    const last = profitSteps(
      doc({ 'Harga menu': 100, 'Laba kotor': 50, Pengeluaran: 90 }),
    ).at(-1)!;
    expect(last).toMatchObject({ value: -40, from: -40, to: 0 });
  });
  it('kosong bila belum ada apa-apa', () => {
    expect(profitSteps(doc({}))).toEqual([]);
  });
});

describe('penjualan dan pengeluaran', () => {
  const end = new Date('2027-01-02T05:00:00Z');
  const sale = (total: number, status = 'lunas') =>
    ({ id: 1, status, total, date: '2027-01-01T05:00:00Z' }) as never;
  it('menjumlahkan per hari dan mengabaikan yang batal', () => {
    const chart = cashflowChart(
      [sale(100), sale(900, 'batal')],
      [{ amount: 40, date: '2027-01-02T05:00:00Z' }],
      2,
      end,
    )!;
    expect(chart.series.map((series) => series.values)).toEqual([
      [100, 0],
      [0, 40],
    ]);
  });
  it('tidak digambar tanpa pengeluaran', () => {
    expect(cashflowChart([sale(100)], [], 2, end)).toBeNull();
  });
});
