import { describe, expect, it } from 'vitest';
import {
  amountText,
  costLevel,
  costShare,
  countGaps,
  ingredientProblem,
  ingredientStock,
  packsToBuy,
  portionsLeft,
  portionsOf,
  priceFor,
  recipeCost,
  salesNeededSince,
  unitCost,
  usageOf,
  type Ingredient,
  type IngredientMove,
  type Recipe,
} from './ingredient';

const DAY = 86_400_000;
const now = Date.parse('2026-05-20T10:00:00.000Z');
const ago = (days: number): string => new Date(now - days * DAY).toISOString();
const milk: Ingredient = {
  id: 'susu',
  name: 'Susu segar',
  unit: 'ml',
  packName: 'karton',
  packSize: 1000,
  packPrice: 20_000,
  minStock: 1000,
};
const beans: Ingredient = {
  id: 'kopi',
  name: 'Biji kopi',
  unit: 'gram',
  packName: 'bungkus',
  packSize: 500,
  packPrice: 100_000,
  minStock: 200,
};
const latte: Recipe = {
  id: 'latte',
  items: [
    { ingredientId: 'kopi', quantity: 18 },
    { ingredientId: 'susu', quantity: 150 },
  ],
  variants: [
    {
      groupName: 'Ukuran',
      optionName: 'Besar',
      items: [{ ingredientId: 'susu', quantity: 50 }],
    },
  ],
};
const big = [{ groupName: 'Ukuran', optionName: 'Besar' }];
const move = (
  kind: IngredientMove['kind'],
  quantity: number,
  days: number,
  extra: Partial<IngredientMove> = {},
): IngredientMove => ({
  id: `${kind}-${days}`,
  ingredientId: 'susu',
  outletId: 'o1',
  kind,
  quantity,
  date: ago(days),
  ...extra,
});

describe('biaya resep', () => {
  it('dihitung dari harga kemasan', () => {
    expect(unitCost(milk)).toBe(20);
    // 18 gram x Rp 200 ditambah 150 ml x Rp 20.
    expect(recipeCost(latte.items, [milk, beans])).toEqual({
      cost: 6_600,
      missing: false,
    });
  });
  it('pilihan menambah bahannya sendiri dan digabung dengan resep dasar', () => {
    expect(portionsOf(latte, big)).toEqual([
      { ingredientId: 'kopi', quantity: 18 },
      { ingredientId: 'susu', quantity: 200 },
    ]);
    expect(portionsOf(latte, null)).toEqual(latte.items);
  });
  it('bahan yang sudah dihapus ditandai, bukan dianggap gratis', () =>
    expect(recipeCost(latte.items, [milk])).toEqual({
      cost: 3_000,
      missing: true,
    }));
  it('kemasan tanpa isi tidak menghasilkan harga tak terhingga', () =>
    expect(unitCost({ packPrice: 5_000, packSize: 0 })).toBe(0));
  it('bagian biaya dinilai terhadap harga jual', () => {
    expect(costLevel(costShare(6_600, 22_000))).toBe('sehat');
    expect(costLevel(costShare(10_000, 22_000))).toBe('tinggi');
    expect(costLevel(costShare(22_000, 22_000))).toBe('rugi');
    expect(costLevel(costShare(5_000, 0))).toBe('rugi');
  });
  it('saran harga dibulatkan ke atas', () => {
    expect(priceFor(6_600, 0.3)).toBe(22_000);
    expect(priceFor(6_700, 0.3)).toBe(22_500);
  });
});

describe('sisa bahan', () => {
  const sold = (quantity: number, days: number, variants?: typeof big) => ({
    productId: 'latte',
    quantity,
    at: now - days * DAY,
    selectedVariants: variants,
  });
  const only = (moves: IngredientMove[], usage: ReturnType<typeof usageOf>) =>
    ingredientStock([milk], moves, usage, now)[0];

  it('hitungan terakhir ditambah masuk, dikurangi terbuang dan terjual', () => {
    const usage = usageOf([sold(4, 1), sold(2, 1, big)], [latte]);
    const row = only(
      [move('hitung', 3000, 3), move('masuk', 2000, 2), move('buang', 100, 1)],
      usage,
    );
    // Terpakai 4 x 150 dan 2 x 200.
    expect(row).toMatchObject({
      used: 1000,
      received: 2000,
      wasted: 100,
      left: 3900,
      state: 'aman',
    });
  });
  it('kejadian sebelum hitungan terakhir tidak dihitung dua kali', () => {
    const row = only(
      [
        move('hitung', 9000, 9),
        move('masuk', 5000, 8),
        move('hitung', 1200, 2),
      ],
      usageOf([sold(10, 5)], [latte]),
    );
    expect(row).toMatchObject({ left: 1200, used: 0, received: 0 });
  });
  it('bahan yang belum pernah dihitung tidak diberi angka tebakan', () =>
    expect(only([move('masuk', 5000, 1)], [])).toMatchObject({
      state: 'belum',
      left: null,
      daysLeft: null,
    }));
  it('hitungan yang terlalu lama diminta diulang', () =>
    expect(only([move('hitung', 5000, 60)], [])).toMatchObject({
      state: 'lama',
      left: null,
    }));
  it('status mengikuti batas dan sisa nol', () => {
    expect(only([move('hitung', 1000, 1)], []).state).toBe('menipis');
    expect(only([move('hitung', 0, 1)], []).state).toBe('habis');
    expect(only([move('hitung', 1001, 1)], []).state).toBe('aman');
  });
  it('perkiraan hari memakai hari yang benar-benar berjalan', () => {
    const row = only(
      [move('hitung', 3000, 2)],
      usageOf([sold(4, 2), sold(4, 1)], [latte]),
    );
    expect(row.daily).toBe(600);
    // Penjualan tepat saat dihitung sudah termasuk di hitungan itu.
    expect(row.left).toBe(2400);
    expect(row.daysLeft).toBe(4);
  });
  it('menu tanpa resep tidak memakai bahan', () =>
    expect(usageOf([{ ...sold(3, 1), productId: 'roti' }], [latte])).toEqual(
      [],
    ));
  it('penjualan dibaca sejak hitungan tertua yang masih berlaku', () => {
    expect(salesNeededSince([], now)).toBe(now - 14 * DAY);
    expect(
      salesNeededSince(
        [
          move('hitung', 1, 30),
          move('hitung', 1, 90, { ingredientId: 'kopi' }),
        ],
        now,
      ),
    ).toBe(now - 30 * DAY);
  });
});

describe('porsi dan belanja', () => {
  const stock = ingredientStock(
    [milk, beans],
    [move('hitung', 1500, 1), move('hitung', 90, 1, { ingredientId: 'kopi' })],
    [],
    now,
  );
  it('porsi dibatasi bahan yang lebih dulu habis', () =>
    expect(portionsLeft(latte, stock)).toEqual({ portions: 5, limit: beans }));
  it('tanpa hitungan tidak ada perkiraan porsi', () =>
    expect(
      portionsLeft(latte, ingredientStock([milk, beans], [], [], now)),
    ).toBeNull());
  it('pembelian dibulatkan ke kemasan utuh', () => {
    const row = { ...stock[0], daily: 300 };
    // Perlu 2.100 untuk tujuh hari ditambah batas 1.000, tersedia 1.500.
    expect(packsToBuy(row, 7)).toBe(2);
    expect(packsToBuy({ ...row, daily: 0 }, 7)).toBe(0);
    expect(packsToBuy({ ...row, left: null }, 7)).toBe(0);
  });
});

describe('selisih hitungan', () => {
  it('nilainya memakai harga bahan dan yang janggal ditandai', () => {
    const gaps = countGaps(
      [
        move('hitung', 980, 2, { expected: 1000 }),
        move('hitung', 700, 1, { expected: 1000 }),
        move('hitung', 700, 3),
        move('masuk', 700, 1),
      ],
      [milk],
    );
    expect(
      gaps.map(({ gap, value, unusual }) => [gap, value, unusual]),
    ).toEqual([
      [-300, -6_000, true],
      [-20, -400, false],
    ]);
  });
});

describe('tulisan dan isian', () => {
  it('jumlah besar memakai kg dan liter', () => {
    expect(amountText(1500, 'ml')).toBe('1,5 liter');
    expect(amountText(250, 'gram')).toBe('250 gram');
    expect(amountText(2000, 'pcs')).toBe('2.000 pcs');
    expect(amountText(-1200, 'gram')).toBe('-1,2 kg');
  });
  it('nama ganda dan kemasan kosong ditolak dengan alasan', () => {
    const { id: _id, ...form } = milk;
    expect(ingredientProblem(form, [beans])).toBeNull();
    expect(ingredientProblem({ ...form, name: ' ' }, [])).toMatch('Nama');
    expect(ingredientProblem({ ...form, name: 'SUSU SEGAR' }, [milk])).toMatch(
      'sudah ada',
    );
    expect(ingredientProblem({ ...form, packSize: 0 }, [])).toMatch('kemasan');
  });
});
