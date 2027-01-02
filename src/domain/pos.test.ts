import { describe, expect, it } from 'vitest';
import {
  addLine,
  cartTotals,
  lineTotal,
  voucherProblem,
  voucherRule,
  type CartLine,
} from './cart';
import { activeChannels, commissionOf, markedUp } from './channels';
import { opnameLines, opnameSummary } from './opname';
import {
  cashSuggestions,
  digitalFee,
  paymentState,
  shareOf,
  splitEvenly,
} from './payment';
import { placeMissing, queueNumber, serviceMode } from './service-mode';
import { countCash, summarizeShift } from './shift';

const line = (over: Partial<CartLine> = {}): CartLine => ({
  key: 'a',
  product: { id: 'kopi', name: 'Kopi', price: 18000, hpp: 7000 },
  qty: 1,
  variants: [],
  notes: '',
  discountType: null,
  discountValue: 0,
  ...over,
});
const besar = [{ groupName: 'Ukuran', optionName: 'Besar', price: 5000 }];

describe('keranjang', () => {
  it('laba menghitung harga varian dan semua potongan', () => {
    const lines = [
      line({
        qty: 2,
        variants: besar,
        discountType: 'percentage',
        discountValue: 10,
      }),
    ];
    expect(cartTotals(lines, { type: 'nominal', value: 1400 }, 11)).toEqual({
      subtotal: 41400,
      discount: 1400,
      net: 40000,
      tax: 4400,
      total: 44400,
      profit: 26000,
    });
  });
  it('potongan tidak pernah melebihi harga', () => {
    expect(
      lineTotal(line({ discountType: 'nominal', discountValue: 99999 })),
    ).toBe(0);
    expect(cartTotals([line()], { type: 'percentage', value: 150 }).total).toBe(
      0,
    );
  });
  it('voucher produk tertentu hanya memotong produk itu', () => {
    const lines = [
      line(),
      line({ key: 'b', product: { id: 'teh', name: 'Teh', price: 8000 } }),
    ];
    expect(
      cartTotals(lines, { type: 'percentage', value: 50, productIds: ['teh'] })
        .discount,
    ).toBe(4000);
  });
  it('voucher kedaluwarsa, nonaktif, atau salah menu ditolak', () => {
    const v = { code: 'A', type: 'nominal', value: 1000, isActive: true };
    expect(voucherProblem(v, [line()])).toBeNull();
    expect(
      voucherProblem({ ...v, validUntil: '2020-01-01' }, [line()]),
    ).toContain('habis');
    expect(voucherProblem({ ...v, isActive: false }, [line()])).toContain(
      'tidak aktif',
    );
    expect(
      voucherProblem({ ...v, applicableProductIds: ['teh'] }, [line()]),
    ).toContain('tidak berlaku');
    expect(
      voucherProblem({ ...v, validFrom: '2099-01-01' }, [line()]),
    ).toContain('belum mulai');
    expect(voucherProblem({ ...v, minSpend: 50_000 }, [line()])).toContain(
      'Rp 50.000',
    );
    expect(voucherProblem(undefined, [line()])).toContain('tidak ditemukan');
    expect(voucherRule(v)).toMatchObject({ type: 'nominal', value: 1000 });
  });
  it('voucher mengikuti belanja minimal dan batas potongan', () => {
    const rule = voucherRule({
      code: 'B',
      type: 'percentage',
      value: 50,
      minSpend: 30_000,
      maxDiscount: 10_000,
    });
    expect(cartTotals([line()], rule).discount).toBe(0);
    expect(cartTotals([line({ qty: 2 })], rule).discount).toBe(10_000);
    expect(
      voucherRule({
        code: 'C',
        type: 'nominal',
        value: 5000,
        maxDiscount: 1000,
      }).maxDiscount,
    ).toBeUndefined();
  });
  it('baris yang sama digabung, bill tersimpan tidak', () => {
    expect(
      addLine(
        [line({ variants: besar })],
        line({ key: 'b', variants: besar, qty: 2 }),
      ),
    ).toMatchObject([{ qty: 3 }]);
    expect(addLine([line({ locked: true })], line({ key: 'b' }))).toHaveLength(
      2,
    );
    expect(
      addLine([line()], line({ key: 'b', notes: 'less sugar' })),
    ).toHaveLength(2);
  });
});

describe('aplikasi ojek online', () => {
  it('menaikkan harga ke kelipatan seratus dan menghitung potongan', () => {
    expect(markedUp(18000, 20)).toBe(21600);
    expect(markedUp(15000, 15)).toBe(17300);
    expect(markedUp(15000, 0)).toBe(15000);
    expect(commissionOf(21600, 20)).toBe(4320);
  });
  it('bill tersimpan memakai harga saat dibuat', () => {
    const naik = { markup: 20, items: new Map() };
    expect(lineTotal(line({ variants: besar }), naik)).toBe(27600);
    expect(lineTotal(line({ variants: besar, locked: true }), naik)).toBe(
      23000,
    );
  });
  it('hanya aplikasi yang dinyalakan yang muncul', () => {
    expect(
      activeChannels({
        gofood: { enabled: true, markup: 0, commission: 0 },
        grabfood: { enabled: false, markup: 0, commission: 0 },
      }),
    ).toEqual(['gofood']);
    expect(activeChannels(undefined)).toEqual([]);
  });
});

describe('pembayaran', () => {
  const pay = (amount: number, fee?: number) => ({
    methodId: 'x',
    methodName: 'X',
    amount,
    fee,
    date: '2027-01-01T00:00:00Z',
  });
  it('biaya digital hanya dari bagian yang dibayar digital', () => {
    expect(digitalFee({ category: 'qris', provider: 'midtrans' }, 100000)).toBe(
      700,
    );
    expect(digitalFee({ category: 'qris', provider: 'manual' }, 100000)).toBe(
      0,
    );
    expect(digitalFee({ category: 'tunai' }, 100000)).toBe(0);
    expect(paymentState(100000, [pay(50000), pay(50350, 350)])).toMatchObject({
      total: 100350,
      paid: 100350,
      remaining: 0,
      change: 0,
      settled: true,
    });
  });
  it('menghitung sisa dan kembalian', () => {
    expect(paymentState(50000, [pay(20000)])).toMatchObject({
      remaining: 30000,
      settled: false,
    });
    expect(paymentState(50000, [pay(20000), pay(50000)])).toMatchObject({
      remaining: 0,
      change: 20000,
      settled: true,
    });
  });
  it('bagi rata selalu kembali ke jumlah semula', () => {
    expect(splitEvenly(100000, 3)).toEqual([33334, 33333, 33333]);
    for (const n of [1, 2, 7])
      expect(splitEvenly(99999, n).reduce((a, b) => a + b)).toBe(99999);
    expect(shareOf(44400, 40000, 10000)).toBe(11100);
    expect(shareOf(0, 0, 0)).toBe(0);
  });
  it('menyarankan pecahan uang yang wajar', () => {
    expect(cashSuggestions(42000)).toEqual([
      42000, 45000, 50000, 60000, 100000,
    ]);
    expect(cashSuggestions(50000)).toEqual([50000, 60000, 100000]);
    expect(cashSuggestions(0)).toEqual([]);
  });
});

describe('mode outlet', () => {
  it('outlet lama dikenali dari meja dan self order', () => {
    expect(serviceMode({ tables: ['Teras - 1'] })).toBe('meja');
    expect(serviceMode({ selfOrderEnabled: true })).toBe('meja');
    expect(serviceMode({})).toBe('kasir');
    expect(serviceMode({ serviceMode: 'antrian', tables: ['1'] })).toBe(
      'antrian',
    );
  });
  it('meja hanya wajib di kafe dengan nomor meja', () => {
    expect(placeMissing('meja', '')).toBe(true);
    expect(placeMissing('meja', 'Bawa Pulang')).toBe(false);
    expect(placeMissing('antrian', 'Makan di Tempat')).toBe(false);
  });
  it('nomor antrian pendek dan berbeda tiap perangkat', () => {
    expect(queueNumber('PST-270101-A7F3-0042')).toBe('A42');
    expect(queueNumber('PST-270101-WEB-3F2A1')).toBe('3F2A1');
  });
});

describe('shift', () => {
  const isCash = (id: string) => id === 'tunai';
  const at = (h: number) => new Date(Date.UTC(2027, 0, 1, h)).toISOString();
  const shift = {
    openingCash: 200000,
    openedAt: at(1),
    closedAt: at(9),
    cashMoves: [
      {
        id: '1',
        type: 'out' as const,
        amount: 25000,
        note: 'Es batu',
        at: at(3),
        by: 'A',
      },
      {
        id: '2',
        type: 'in' as const,
        amount: 50000,
        note: 'Tukar uang',
        at: at(4),
        by: 'A',
      },
    ],
  };
  const sale = (over: object) => ({
    id: 's',
    status: 'lunas',
    total: 42000,
    profit: 1,
    date: at(2),
    closedAt: at(2),
    payments: [{ methodId: 'tunai', amount: 50000, date: at(2) }],
    change: 8000,
    items: [{ productName: 'Kopi', quantity: 2, subtotal: 42000 }],
    ...over,
  });
  it('uang seharusnya = modal + tunai + masuk - keluar', () => {
    const s = summarizeShift(
      shift,
      [
        sale({}),
        sale({
          channel: 'gofood',
          payments: [
            {
              methodId: 'channel:gofood',
              methodName: 'GoFood',
              amount: 42000,
              date: at(3),
            },
          ],
          change: 0,
        }),
      ],
      isCash,
      () => undefined,
    );
    expect(s).toMatchObject({
      sales: 84000,
      count: 2,
      cashSales: 42000,
      cashIn: 50000,
      cashOut: 25000,
      expected: 267000,
      items: 4,
    });
    expect(s.channels).toEqual([{ id: 'gofood', amount: 42000, count: 1 }]);
  });
  it('bill kemarin yang dibayar di shift ini ikut, pembayaran di luar shift tidak', () => {
    const s = summarizeShift(
      shift,
      [
        sale({
          date: '2026-12-31T05:00:00Z',
          closedAt: at(5),
          payments: [{ methodId: 'tunai', amount: 42000, date: at(5) }],
          change: 0,
        }),
        sale({
          closedAt: at(12),
          payments: [{ methodId: 'tunai', amount: 42000, date: at(12) }],
          change: 0,
        }),
      ],
      isCash,
      () => undefined,
    );
    expect(s).toMatchObject({ count: 1, cashSales: 42000 });
  });
  it('uang muka bill yang belum lunas masuk laci, pesanan batal tidak', () => {
    const s = summarizeShift(
      shift,
      [
        sale({
          status: 'belum lunas',
          closedAt: null,
          payments: [{ methodId: 'tunai', amount: 20000, date: at(2) }],
          change: 0,
        }),
        sale({ status: 'belum lunas', payments: [] }),
        sale({ status: 'batal', voidedAt: at(3) }),
      ],
      isCash,
      () => undefined,
    );
    expect(s).toMatchObject({
      count: 0,
      sales: 0,
      cashSales: 20000,
      unpaid: 2,
      voids: 1,
      voidTotal: 42000,
    });
  });
  it('uang tunai transaksi shift lalu yang dibatalkan sekarang keluar dari laci', () => {
    const before = '2026-12-31T05:00:00Z';
    const old = (methodId: string, over: object = {}) =>
      sale({
        status: 'batal',
        date: before,
        closedAt: before,
        voidedAt: at(4),
        payments: [{ methodId, amount: 50000, date: before }],
        ...over,
      });
    const s = summarizeShift(
      shift,
      [
        old('tunai'),
        old('qris', { change: 0 }),
        // Dibatalkan di shift lain, jadi bukan urusan laci ini.
        old('tunai', { voidedAt: at(12) }),
      ],
      isCash,
      () => undefined,
    );
    // Yang kembali 42.000, bukan 50.000, karena kembaliannya sudah diberikan waktu itu.
    expect(s).toMatchObject({ cashSales: 0, cashRefunds: 42000 });
    expect(s.expected).toBe(200000 + 50000 - 25000 - 42000);
  });
  it('potongan per menu ikut dihitung sebagai diskon', () => {
    const s = summarizeShift(
      shift,
      [
        sale({
          discountAmount: 2000,
          items: [
            {
              productName: 'Kopi',
              quantity: 2,
              subtotal: 42000,
              discountAmount: 3000,
            },
          ],
        }),
      ],
      isCash,
      () => undefined,
    );
    expect(s.discount).toBe(5000);
  });
  it('menjumlah pecahan uang', () =>
    expect(countCash({ 100000: 2, 2000: 3 })).toBe(206000));
});

describe('stok opname', () => {
  it('memisahkan yang cocok, kurang, lebih, dan belum dihitung', () => {
    const row = (system: number, counted: number | null) => ({
      productId: 'x',
      productName: 'X',
      unit: 'pcs',
      hpp: 1000,
      system,
      counted,
    });
    expect(
      opnameSummary([row(10, 10), row(10, 7), row(5, 6), row(3, null)]),
    ).toEqual({
      total: 4,
      counted: 3,
      matched: 1,
      less: 1,
      more: 1,
      lossValue: 3000,
      gainValue: 1000,
    });
  });
  it('memakai stok saat barang dihitung, bukan stok sekarang', () => {
    const [a, b] = opnameLines(
      [
        { id: 1, name: 'Teh', stock: 4 },
        { id: 2, name: 'Kopi', stock: 9 },
      ],
      [{ productId: '1', counted: 5, system: 5, at: '', by: '' }],
    );
    expect([a.system, a.counted]).toEqual([5, 5]);
    expect([b.system, b.counted]).toEqual([9, null]);
  });
});
