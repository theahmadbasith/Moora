/**
 * Bahan baku dan resep. Sisa bahan dihitung dari hitungan fisik terakhir, ditambah barang masuk,
 * dikurangi yang terbuang dan yang terpakai oleh penjualan. Kasir tidak perlu mencatat apa pun,
 * dan penjualan saat offline tetap ikut terhitung begitu terkirim.
 */
export const UNITS = ['gram', 'ml', 'pcs'] as const;
export type Unit = (typeof UNITS)[number];

export interface Ingredient {
  id: string;
  name: string;
  /** Satuan pakai di resep. */
  unit: Unit;
  /** Kemasan saat membeli, misalnya "karton" berisi 1.000 ml. */
  packName: string;
  packSize: number;
  packPrice: number;
  /** Batas sisa sebelum diminta membeli lagi, dalam satuan pakai. */
  minStock: number;
  supplierId?: string | null;
}
export interface Portion {
  ingredientId: string;
  quantity: number;
}
export interface VariantPortions {
  groupName: string;
  optionName: string;
  items: Portion[];
}
export interface Recipe {
  id: string;
  items: Portion[];
  /** Tambahan bahan saat pilihan ini diambil, misalnya ukuran besar. */
  variants?: VariantPortions[];
}
export type MoveKind = 'masuk' | 'buang' | 'hitung';
export interface IngredientMove {
  id: string;
  ingredientId: string;
  outletId: string;
  kind: MoveKind;
  /** Dalam satuan pakai. Untuk `hitung`, ini jumlah fisik yang ditemukan. */
  quantity: number;
  /** Perkiraan sistem saat dihitung, untuk melihat selisihnya. */
  expected?: number | null;
  cost?: number | null;
  note?: string;
  by?: string;
  date: string;
}
interface SoldLine {
  productId: string | number;
  quantity: number;
  selectedVariants?: { groupName?: string; optionName?: string }[] | null;
}
export interface Usage {
  ingredientId: string;
  quantity: number;
  /** Waktu terjual dalam milidetik. */
  at: number;
}

const DAY = 86_400_000;
/** Hitungan yang lebih tua dari ini perlu diulang, karena selisih kecil terus menumpuk. */
export const COUNT_VALID_DAYS = 45;
/** Pemakaian harian dirata-rata dari paling banyak sekian hari terakhir. */
const PACE_DAYS = 14;
/** Porsi terbuang, tumpah, atau kurang takar yang masih dianggap wajar. */
const FAIR_GAP = 0.05;

/** Harga satu gram, ml, atau pcs. */
export const unitCost = (
  item: Pick<Ingredient, 'packPrice' | 'packSize'>,
): number => (item.packSize > 0 ? item.packPrice / item.packSize : 0);

/** Bahan untuk satu porsi, termasuk tambahan dari pilihan yang diambil. */
export function portionsOf(
  recipe: Recipe,
  chosen: SoldLine['selectedVariants'] = [],
): Portion[] {
  const extra = (recipe.variants ?? []).filter((variant) =>
    chosen?.some(
      (pick) =>
        pick.groupName === variant.groupName &&
        pick.optionName === variant.optionName,
    ),
  );
  const total = new Map<string, number>();
  for (const { ingredientId, quantity } of [
    ...recipe.items,
    ...extra.flatMap((variant) => variant.items),
  ])
    total.set(ingredientId, (total.get(ingredientId) ?? 0) + quantity);
  return [...total].map(([ingredientId, quantity]) => ({
    ingredientId,
    quantity,
  }));
}

export interface RecipeCost {
  cost: number;
  /** Ada bahan di resep yang sudah dihapus, jadi biayanya belum lengkap. */
  missing: boolean;
}
export function recipeCost(
  portions: Portion[],
  ingredients: Ingredient[],
): RecipeCost {
  let cost = 0;
  let missing = false;
  for (const portion of portions) {
    const item = ingredients.find((entry) => entry.id === portion.ingredientId);
    if (item) cost += unitCost(item) * portion.quantity;
    else missing = true;
  }
  return { cost: Math.round(cost), missing };
}

/** Bagian harga jual yang habis untuk bahan. Kafe umumnya menjaga di bawah 35 persen. */
export const costShare = (cost: number, price: number): number | null =>
  price > 0 ? cost / price : null;
export type CostLevel = 'sehat' | 'tinggi' | 'rugi';
export function costLevel(share: number | null): CostLevel {
  if (share === null || share >= 1) return 'rugi';
  return share > 0.35 ? 'tinggi' : 'sehat';
}

/** Harga jual supaya biaya bahan menjadi sekian bagian dari harga, dibulatkan ke Rp 500 di atasnya. */
export const priceFor = (cost: number, share: number): number =>
  share > 0 ? Math.ceil(cost / share / 500) * 500 : 0;

/** Pemakaian bahan dari baris penjualan. Menu tanpa resep tidak menghasilkan apa pun. */
export function usageOf(
  lines: (SoldLine & { at: number })[],
  recipes: Recipe[],
): Usage[] {
  const known = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  return lines.flatMap((line) => {
    const recipe = known.get(String(line.productId));
    return recipe
      ? portionsOf(recipe, line.selectedVariants).map((portion) => ({
          ingredientId: portion.ingredientId,
          quantity: portion.quantity * line.quantity,
          at: line.at,
        }))
      : [];
  });
}

export type StockState = 'belum' | 'lama' | 'habis' | 'menipis' | 'aman';
export interface IngredientStock {
  ingredient: Ingredient;
  state: StockState;
  /** Null bila belum pernah dihitung atau hitungannya sudah terlalu lama. */
  left: number | null;
  daily: number;
  daysLeft: number | null;
  countedAt: string | null;
  used: number;
  received: number;
  wasted: number;
}

const sum = (rows: { quantity: number }[]): number =>
  rows.reduce((total, row) => total + row.quantity, 0);
const latestCount = (moves: IngredientMove[]): IngredientMove | undefined =>
  moves
    .filter((move) => move.kind === 'hitung')
    .sort((a, b) => b.date.localeCompare(a.date))[0];

/** Awal penjualan yang perlu dibaca: hitungan berlaku yang paling tua, minimal dua minggu. */
export function salesNeededSince(moves: IngredientMove[], now: number): number {
  const ids = [...new Set(moves.map((move) => move.ingredientId))];
  const oldest = now - COUNT_VALID_DAYS * DAY;
  const counted = ids
    .map((id) => latestCount(moves.filter((move) => move.ingredientId === id)))
    .map((move) => (move ? Date.parse(move.date) : now))
    .filter((at) => at >= oldest);
  return Math.min(now - PACE_DAYS * DAY, ...counted);
}

export function ingredientStock(
  ingredients: Ingredient[],
  moves: IngredientMove[],
  usage: Usage[],
  now: number,
): IngredientStock[] {
  return ingredients.map((ingredient) => {
    const own = moves.filter((move) => move.ingredientId === ingredient.id);
    const spent = usage.filter((row) => row.ingredientId === ingredient.id);
    const recent = spent.filter((row) => row.at >= now - PACE_DAYS * DAY);
    // Dibagi hari sejak pemakaian pertama, supaya resep baru tidak terlihat hemat.
    const first = Math.min(now, ...recent.map((row) => row.at));
    const daily =
      sum(recent) /
      Math.min(PACE_DAYS, Math.max(1, Math.ceil((now - first) / DAY)));
    const count = latestCount(own);
    const from = count ? Date.parse(count.date) : 0;
    const later = (kind: MoveKind) =>
      sum(
        own.filter(
          (move) => move.kind === kind && Date.parse(move.date) > from,
        ),
      );
    const used = count ? sum(spent.filter((row) => row.at > from)) : 0;
    const received = later('masuk');
    const wasted = later('buang');
    const base = {
      ingredient,
      daily,
      countedAt: count?.date ?? null,
      used,
      received,
      wasted,
    };
    if (!count || now - from > COUNT_VALID_DAYS * DAY)
      return {
        ...base,
        state: count ? ('lama' as const) : ('belum' as const),
        left: null,
        daysLeft: null,
      };
    const left = count.quantity + received - wasted - used;
    return {
      ...base,
      left,
      daysLeft: daily > 0 ? Math.max(0, Math.floor(left / daily)) : null,
      state:
        left <= 0
          ? ('habis' as const)
          : left <= ingredient.minStock
            ? ('menipis' as const)
            : ('aman' as const),
    };
  });
}

/** Sisa porsi yang masih bisa dibuat, dan bahan yang lebih dulu habis. */
export function portionsLeft(
  recipe: Recipe,
  stock: IngredientStock[],
): { portions: number; limit: Ingredient } | null {
  let result: { portions: number; limit: Ingredient } | null = null;
  for (const portion of recipe.items) {
    const row = stock.find(
      (entry) => entry.ingredient.id === portion.ingredientId,
    );
    if (!row || row.left === null || portion.quantity <= 0) continue;
    const portions = Math.max(0, Math.floor(row.left / portion.quantity));
    if (!result || portions < result.portions)
      result = { portions, limit: row.ingredient };
  }
  return result;
}

export interface CountGap {
  move: IngredientMove;
  ingredient: Ingredient;
  gap: number;
  value: number;
  /** Selisihnya lebih besar daripada tumpah dan salah takar yang biasa. */
  unusual: boolean;
}
/** Selisih tiap hitungan dengan perkiraan. Kurang berarti ada bahan yang keluar tanpa penjualan. */
export function countGaps(
  moves: IngredientMove[],
  ingredients: Ingredient[],
): CountGap[] {
  return moves
    .filter((move) => move.kind === 'hitung' && move.expected != null)
    .flatMap((move) => {
      const ingredient = ingredients.find(
        (entry) => entry.id === move.ingredientId,
      );
      if (!ingredient) return [];
      const gap = move.quantity - move.expected!;
      return [
        {
          move,
          ingredient,
          gap,
          value: Math.round(gap * unitCost(ingredient)),
          unusual: Math.abs(gap) > Math.abs(move.expected!) * FAIR_GAP,
        },
      ];
    })
    .sort((a, b) => b.move.date.localeCompare(a.move.date));
}

const number = (value: number): string =>
  value.toLocaleString('id-ID', { maximumFractionDigits: 1 });
/** 1.500 ml ditulis 1,5 liter supaya cepat dibaca. */
export function amountText(quantity: number, unit: Unit): string {
  if (unit !== 'pcs' && Math.abs(quantity) >= 1000)
    return `${(quantity / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${unit === 'gram' ? 'kg' : 'liter'}`;
  return `${number(quantity)} ${unit}`;
}

/** Banyak kemasan yang perlu dibeli supaya cukup sekian hari dan tetap di atas batas. */
export function packsToBuy(row: IngredientStock, days: number): number {
  if (row.left === null || row.ingredient.packSize <= 0) return 0;
  const need = row.daily * days + row.ingredient.minStock - row.left;
  return need > 0 ? Math.ceil(need / row.ingredient.packSize) : 0;
}

/** Masalah pada isian bahan, atau null bila sudah benar. */
export function ingredientProblem(
  form: Omit<Ingredient, 'id'>,
  others: Pick<Ingredient, 'name'>[],
): string | null {
  const name = form.name.trim().toLowerCase();
  if (!name) return 'Nama bahan belum diisi.';
  if (others.some((entry) => entry.name.trim().toLowerCase() === name))
    return 'Bahan dengan nama ini sudah ada.';
  if (form.packSize <= 0) return 'Isi tiap kemasan belum diisi.';
  return null;
}
