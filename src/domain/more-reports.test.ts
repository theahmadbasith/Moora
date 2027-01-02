import { describe, expect, it } from 'vitest';
import { channelReport, type ChannelSale } from './channel-report';
import { promoReport, type PromoItem, type PromoSale } from './promo-report';
import { presets, type ReportDoc, type ReportItem } from './report';
import { taxRateOf, taxReport } from './tax-report';

const head = { place: 'Semua outlet', from: '2027-01-04', to: '2027-01-10' };
const sale = (id: string, part: Partial<ChannelSale & PromoSale> = {}) =>
  ({
    id,
    status: 'lunas',
    date: '2027-01-04T12:00:00+07:00',
    subtotal: 20_000,
    discountAmount: 0,
    taxAmount: 0,
    total: 20_000,
    profit: 8_000,
    outletId: 'a',
    receiptNumber: `R-${id}`,
    ...part,
  }) as ChannelSale & PromoSale;
const item = (order: string, part: Partial<PromoItem> = {}) =>
  ({
    transactionId: order,
    productId: 'kopi',
    productName: 'Kopi',
    quantity: 1,
    price: 20_000,
    hpp: 8_000,
    subtotal: 20_000,
    ...part,
  }) as ReportItem & PromoItem;
const fact = (doc: ReportDoc, label: string) =>
  doc.facts.find((row) => row.label === label)?.value;
const table = (doc: ReportDoc, title: string) =>
  doc.tables.find((row) => row.title === title)!;

describe('laporan pajak', () => {
  const sales = [
    sale('1', { taxAmount: 2_000, total: 22_000 }),
    // Potongan mengurangi dasar pajak, biaya layanan tidak ikut.
    sale('2', {
      discountAmount: 10_000,
      taxAmount: 1_100,
      total: 12_100,
      adminFee: 1_000,
      outletId: 'b',
      date: '2027-01-05T09:00:00+07:00',
    }),
    sale('3', { channel: 'gofood', channelCommission: 4_000 }),
    sale('4', { status: 'batal', taxAmount: 2_000 }),
    sale('5', { taxAmount: 2_000, date: '2027-01-11T00:00:00+07:00' }),
  ];
  const doc = taxReport(head, sales, 'PBJT', (id) => `Outlet ${id}`);
  it('menjumlahkan pajak dan dasar pengenaannya dari penjualan lunas', () => {
    expect(fact(doc, 'PBJT terkumpul')).toBe(3_100);
    expect(fact(doc, 'Dasar pengenaan pajak (DPP)')).toBe(30_000);
    expect(fact(doc, 'Penjualan termasuk pajak')).toBe(33_100);
    expect(fact(doc, 'Transaksi kena pajak')).toBe(2);
  });
  it('memisahkan tarif lama dan baru', () => {
    expect(table(doc, 'Ringkasan tarif').rows).toEqual([
      ['PBJT 11%', 1, 10_000, 1_100, 11_100],
      ['PBJT 10%', 1, 20_000, 2_000, 22_000],
    ]);
  });
  it('menunjukkan penjualan yang tidak dipungut pajak', () => {
    expect(table(doc, 'Penjualan tanpa pajak').rows).toEqual([
      ['Ojek online', 1, 20_000],
    ]);
  });
  it('jumlah per hari dan per outlet sama dengan totalnya', () => {
    for (const title of ['Pajak per hari', 'Pajak tiap outlet']) {
      const { rows, total } = table(doc, title);
      expect(rows.reduce((n, row) => n + Number(row[3]), 0)).toBe(total![3]);
    }
  });
  it('periode panjang dikelompokkan per bulan', () => {
    const year = { ...head, from: '2026-02-01', to: '2027-01-31' };
    expect(
      table(
        taxReport(year, sales, 'PPN', () => ''),
        'Pajak per bulan',
      ).rows[0],
    ).toEqual(['01/2027', 3, 50_000, 5_100, 55_100]);
  });
  it('potongan penuh tidak menghasilkan tarif rusak', () => {
    expect(taxRateOf(sale('x', { discountAmount: 20_000 }))).toBe(0);
  });
});

describe('laporan ojek online', () => {
  const sales = [
    sale('1', {
      channel: 'gofood',
      channelCommission: 4_000,
      channelRef: 'F-1',
    }),
    sale('2', { channel: 'grabfood', channelCommission: 3_600 }),
    sale('3', { total: 40_000 }),
    sale('4', { channel: 'gofood', status: 'batal', channelCommission: 4_000 }),
  ];
  const doc = channelReport(head, sales, [item('1'), item('2'), item('3')]);
  it('menghitung uang yang dicairkan setelah komisi', () => {
    expect(fact(doc, 'Penjualan di aplikasi')).toBe(40_000);
    expect(fact(doc, 'Uang yang diterima')).toBe(32_400);
    expect(fact(doc, 'Pesanan')).toBe(2);
  });
  it('membagi per aplikasi dengan porsinya dari semua penjualan', () => {
    expect(table(doc, 'Tiap aplikasi').rows).toEqual([
      ['GoFood', 1, 20_000, 4_000, 16_000, 25],
      ['GrabFood', 1, 20_000, 3_600, 16_400, 25],
    ]);
  });
  it('memakai nomor pesanan aplikasi, atau nomor struk bila kosong', () => {
    expect(
      table(doc, 'Rincian pesanan')
        .rows.map((row) => row[2])
        .sort(),
    ).toEqual(['F-1', 'R-2']);
  });
  it('penjualan langsung tidak ikut menu terlaris aplikasi', () => {
    const rows = table(doc, 'Menu terlaris di aplikasi').rows;
    expect(rows.reduce((n, row) => n + Number(row[2]), 0)).toBe(2);
  });
  it('kosong bila belum ada pesanan', () => {
    const none = channelReport(head, [], []);
    expect(none.charts).toEqual([]);
    expect(none.facts.every((row) => Number.isFinite(row.value))).toBe(true);
  });
});

describe('laporan promo', () => {
  const sales = [
    sale('1', { voucherCode: 'HEMAT', discountAmount: 5_000, total: 15_000 }),
    sale('2', { discountAmount: 2_000, total: 18_000 }),
    sale('3', { total: 17_000, subtotal: 17_000 }),
    sale('4'),
    sale('5', { voucherCode: 'HEMAT', discountAmount: 5_000, status: 'batal' }),
  ];
  const doc = promoReport(head, sales, [
    item('3', { discountAmount: 3_000, subtotal: 17_000 }),
    item('5', { discountAmount: 9_000 }),
  ]);
  it('menggabungkan voucher, potongan kasir, dan potongan menu', () => {
    expect(fact(doc, 'Potongan diberikan')).toBe(10_000);
    expect(fact(doc, 'Transaksi dengan promo')).toBe(3);
    expect(table(doc, 'Jenis potongan').rows).toEqual([
      ['Voucher', 1, 5_000, 50],
      ['Potongan dari kasir', 1, 2_000, 20],
      ['Potongan per menu', 1, 3_000, 30],
    ]);
  });
  it('membandingkan belanja dengan dan tanpa promo', () => {
    expect(fact(doc, 'Rata-rata dengan promo')).toBe(16_667);
    expect(fact(doc, 'Rata-rata tanpa promo')).toBe(20_000);
  });
});

it('bulan lalu selalu satu bulan penuh', () => {
  const last = (today: string) =>
    presets(today).find((row) => row.label === 'Bulan lalu')!.range;
  expect(last('2027-03-31')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  expect(last('2027-01-02')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
});
