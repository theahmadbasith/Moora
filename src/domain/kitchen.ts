/** Tahap pesanan di dapur. Dipakai dapur, kasir, dan self order. */
export const SELF_ORDER = 'self_order';

export const KITCHEN_STEPS = [
  'diproses',
  'dimasak',
  'disiapkan',
  'siap',
  'diantarkan',
] as const;
export type KitchenStep = (typeof KITCHEN_STEPS)[number];
/** `pending`: pesanan web yang dibayar di kasir dan belum diterima. */
export type KitchenStatus = 'pending' | KitchenStep;

export const STAGE_LABEL: Record<KitchenStatus, string> = {
  pending: 'Menunggu kasir',
  diproses: 'Pesanan masuk',
  dimasak: 'Dimasak',
  disiapkan: 'Disiapkan',
  siap: 'Siap',
  diantarkan: 'Selesai',
};

export const stageLabel = (status?: string | null): string | null =>
  STAGE_LABEL[status as KitchenStatus] ?? null;

/** Pesanan masih harus dikerjakan atau diserahkan. */
export const isInProgress = (status?: string | null): boolean =>
  !!status && status !== 'diantarkan' && status in STAGE_LABEL;

export function nextStage(status?: string | null): KitchenStep | null {
  if (!status || status === 'pending') return 'diproses';
  const at = KITCHEN_STEPS.indexOf(status as KitchenStep);
  return at < 0 ? null : (KITCHEN_STEPS[at + 1] ?? null);
}

interface Line {
  productId: string | number;
}
interface Catalog {
  id?: string | number;
  categoryId: string | number;
}
interface Group {
  id?: string | number;
  needsKitchen?: boolean;
}

/** Ada menu yang perlu dimasak. Kategori tanpa pengaturan dianggap perlu dapur. */
export function needsKitchen(
  lines: Line[],
  products: Catalog[],
  categories: Group[],
): boolean {
  const skip = new Set(
    categories.filter((c) => c.needsKitchen === false).map((c) => String(c.id)),
  );
  const category = new Map(
    products.map((p) => [String(p.id), String(p.categoryId)]),
  );
  return lines.some((l) => !skip.has(category.get(String(l.productId)) ?? ''));
}

/** Tahap pesanan kasir setelah isinya disimpan. Menambah menu ke pesanan yang sudah siap mengirimnya lagi ke dapur. */
export function stageAfterSave(
  current: string | null | undefined,
  toKitchen: boolean,
  changed: boolean,
): string | null {
  if (!toKitchen) return current ?? null;
  if (!current || current === 'pending') return 'diproses';
  return changed && (current === 'siap' || current === 'diantarkan')
    ? 'diproses'
    : current;
}

export interface TicketLine {
  productId: string | number;
  productName: string;
  quantity: number;
  selectedVariants?: { optionName: string }[] | null;
  notes?: string | null;
}
/** Jumlah tiap baris yang sudah keluar di kertas. */
export type Printed = Record<string, number>;
const lineKey = (l: TicketLine) =>
  [
    l.productId,
    (l.selectedVariants ?? []).map((v) => v.optionName).join('+'),
    l.notes ?? '',
  ].join('|');

/** Yang belum pernah dicetak. Pesanan yang ditambah hanya mencetak tambahannya. */
export function ticketLines<T extends TicketLine>(
  lines: T[],
  printed: Printed | undefined,
): { lines: T[]; printed: Printed; extra: boolean } {
  const left = { ...printed };
  const total: Printed = {};
  const fresh: T[] = [];
  for (const l of lines) {
    const key = lineKey(l);
    total[key] = (total[key] ?? 0) + l.quantity;
    const done = Math.min(left[key] ?? 0, l.quantity);
    left[key] = (left[key] ?? 0) - done;
    if (l.quantity > done) fresh.push({ ...l, quantity: l.quantity - done });
  }
  // Baris yang dikurangi tetap diingat sebagai tercetak, supaya tidak keluar lagi saat ditambah kembali.
  for (const [key, n] of Object.entries(printed ?? {}))
    total[key] = Math.max(total[key] ?? 0, n);
  return { lines: fresh, printed: total, extra: !!printed };
}

interface CookLine {
  transactionId?: string | number;
  productName: string;
  quantity: number;
  selectedVariants?: { optionName: string }[] | null;
  notes?: string | null;
}
export interface CookTotal {
  name: string;
  variant: string;
  quantity: number;
  orders: number;
}

/** Jumlah tiap menu dari semua pesanan yang belum selesai dimasak, supaya bisa dimasak sekaligus. */
export function cookTotals(lines: CookLine[]): CookTotal[] {
  const totals = new Map<string, CookTotal & { ids: Set<string> }>();
  for (const line of lines) {
    const variant = (line.selectedVariants ?? [])
      .map((v) => v.optionName)
      .join(', ');
    const key = `${line.productName}|${variant}`;
    const row = totals.get(key) ?? {
      name: line.productName,
      variant,
      quantity: 0,
      orders: 0,
      ids: new Set<string>(),
    };
    row.quantity += line.quantity;
    row.ids.add(String(line.transactionId));
    totals.set(key, row);
  }
  return [...totals.values()]
    .map(({ ids, ...row }) => ({ ...row, orders: ids.size }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
}

export type Urgency = 'baru' | 'perlu-cepat' | 'terlambat';
/** Menit tunggu sebelum tiket berubah warna. */
export const SOON_MINUTES = 10;
export const LATE_MINUTES = 20;
export const urgencyOf = (minutes: number): Urgency =>
  minutes >= LATE_MINUTES
    ? 'terlambat'
    : minutes >= SOON_MINUTES
      ? 'perlu-cepat'
      : 'baru';
