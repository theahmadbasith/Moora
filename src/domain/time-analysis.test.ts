import { describe, expect, it } from 'vitest';
import type { ReportItem, ReportSale } from './report';
import {
  busyBy,
  byHour,
  dayParts,
  hourChart,
  hourSpan,
  outletPeaks,
  productPeaks,
  timeNotes,
  timeReport,
  top,
  weekdayAverages,
  weekdayCounts,
} from './time-analysis';

const sale = (
  id: string,
  date: string,
  part: Partial<ReportSale> = {},
): ReportSale => ({
  id,
  status: 'lunas',
  date: `${date}:00+07:00`,
  total: 10_000,
  subtotal: 10_000,
  profit: 4_000,
  outletId: 'a',
  ...part,
});
const item = (
  order: string,
  productId: string,
  quantity: number,
): ReportItem => ({
  transactionId: order,
  productId,
  productName: productId.toUpperCase(),
  quantity,
  price: 5_000,
  hpp: 2_000,
  subtotal: 5_000 * quantity,
});
// 4 Januari 2027 adalah hari Senin.
const week = { from: '2027-01-04', to: '2027-01-10' };
const sales = [
  sale('1', '2027-01-04T07:10'),
  sale('2', '2027-01-04T12:05', { total: 30_000 }),
  sale('3', '2027-01-05T12:40', { outletId: 'b' }),
  sale('4', '2027-01-05T12:50', { status: 'batal' }),
  sale('5', '2027-01-09T19:30', { outletId: 'b' }),
];
const items = [
  item('1', 'kopi', 1),
  item('2', 'nasi', 3),
  item('3', 'nasi', 1),
  item('3', 'kopi', 1),
  item('4', 'nasi', 50),
  item('5', 'teh', 2),
];

describe('ukuran keramaian', () => {
  it('menghitung transaksi lunas per jam WIB', () => {
    const hours = byHour(busyBy(sales, items, 'transaksi'));
    expect([hours[7], hours[12], hours[19]]).toEqual([1, 2, 1]);
  });
  it('bisa dihitung sebagai rupiah atau porsi', () => {
    expect(byHour(busyBy(sales, items, 'penjualan'))[12]).toBe(40_000);
    expect(byHour(busyBy(sales, items, 'porsi'))[12]).toBe(5);
  });
  it('bisa dibatasi ke satu menu', () => {
    expect(byHour(busyBy(sales, items, 'porsi', 'nasi'))[12]).toBe(4);
    expect(byHour(busyBy(sales, items, 'transaksi', 'kopi'))[12]).toBe(1);
    expect(byHour(busyBy(sales, items, 'penjualan', 'kopi'))[12]).toBe(5_000);
  });
  it('tanggal rusak tidak menggagalkan laporan', () => {
    expect(
      busyBy([sale('x', 'bukan-tanggal')], [], 'transaksi').peak,
    ).toBeNull();
  });
});

describe('rata-rata hari', () => {
  it('memakai jumlah hari sebenarnya di periode', () => {
    expect(weekdayCounts(week)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    // Delapan hari dari Senin berisi dua Senin.
    expect(weekdayCounts({ from: '2027-01-04', to: '2027-01-11' })[0]).toBe(2);
  });
  it('Senin yang muncul dua kali dibagi dua', () => {
    const range = { from: '2027-01-04', to: '2027-01-11' };
    expect(
      weekdayAverages(busyBy(sales, items, 'transaksi'), range).slice(0, 2),
    ).toEqual([1, 1]);
  });
});

describe('waktu teramai', () => {
  it('tiap menu menurut porsinya', () => {
    const [first] = productPeaks(sales, items);
    expect(first).toMatchObject({
      name: 'NASI',
      total: 4,
      hour: 12,
      day: 0,
      hourShare: 100,
      part: 'Siang',
    });
  });
  it('tiap outlet menurut transaksinya', () => {
    const rows = outletPeaks(sales, (id) => ({ a: 'Pusat', b: 'Cabang' })[id]);
    expect(rows.map((row) => [row.name, row.total])).toEqual([
      ['Cabang', 2],
      ['Pusat', 2],
    ]);
  });
  it('bagian hari menyebut menu yang paling dicari', () => {
    const noon = dayParts(sales, items).find((part) => part.name === 'Siang');
    expect(noon).toMatchObject({
      count: 2,
      total: 40_000,
      average: 20_000,
      best: 'NASI',
    });
  });
  it('tidak ada puncak bila kosong', () => {
    expect(top([0, 0])).toBeNull();
    expect(hourChart(busyBy([], [], 'transaksi'), 'transaksi').labels).toEqual(
      [],
    );
  });
  it('jam terakhir berlanjut ke tengah malam', () => {
    expect(hourSpan(23)).toBe('23.00 sampai 00.00');
  });
});

describe('laporan dan saran', () => {
  const head = { place: 'Semua', ...week };
  it('tabel outlet hanya ada bila outletnya lebih dari satu', () => {
    const titles = (rows: ReportSale[]) =>
      timeReport(head, rows, items, (id) => id).doc.tables.map((t) => t.title);
    expect(titles(sales)).toContain('Waktu teramai tiap outlet');
    expect(titles([sales[0]])).not.toContain('Waktu teramai tiap outlet');
  });
  it('diam selama datanya belum cukup', () => {
    expect(timeNotes(busyBy(sales, items, 'transaksi'), week, [])).toEqual([]);
  });
  it('menyebut jam dan hari yang benar saat datanya cukup', () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      sale(`n${i}`, i < 9 ? '2027-01-08T18:00' : '2027-01-04T10:00'),
    );
    const notes = timeNotes(busyBy(many, [], 'transaksi'), week, []);
    expect(notes[0]).toContain('18.00 sampai 19.00 menampung 75%');
    expect(notes[1]).toContain('Jumat paling ramai');
  });
});
