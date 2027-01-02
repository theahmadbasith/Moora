import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { liveDoc, liveKey, liveReady, liveRows, watch } from '@/data/live';
import { settle } from '@/data/sync';
import { useOutletScope } from '@/data/scope';
import type { ServiceMode } from '@/domain/service-mode';
import type { ChannelSettings } from '@/domain/channels';

// ══════════════════════════════════════════════════════════
//  Types
// ══════════════════════════════════════════════════════════
export interface ProductVariantOption {
  name: string;
  price: number;
}
export interface ProductVariantGroup {
  name: string;
  type: 'single' | 'multiple';
  required: boolean;
  options: ProductVariantOption[];
}
export interface Category {
  id?: string | number;
  name: string;
  color: string;
  icon: string;
  order?: number;
  createdAt?: string;
  needsKitchen?: boolean;
}
export interface Product extends TimedPrice {
  id?: string | number;
  name: string;
  description?: string | null;
  sku: string;
  categoryId: string | number;
  price: number;
  hpp: number;
  stock: number;
  trackStock?: boolean;
  unit: string;
  variants?: ProductVariantGroup[];
  photo?: string;
  barcode?: string;
  brandId?: string | null;
  outletIds?: (string | number)[];
}
/** Terisi saat harga berdasarkan waktu sedang berlaku. */
export interface TimedPrice {
  normalPrice?: number;
  priceRule?: string;
}
export interface ExpenseCategory {
  id?: string | number;
  name: string;
  color: string;
  icon: string;
  order?: number;
  isDefault?: number;
  createdAt?: string;
  isDeleted?: number;
}
export interface Expense {
  id?: string | number;
  title: string;
  categoryId: string | number;
  amount: number;
  paymentMethodId: string | number;
  date: string;
  notes?: string;
  createdAt?: string;
  isDeleted?: boolean;
  outletId?: string | number;
}
export interface Supplier {
  id?: string | number;
  name: string;
  phone: string;
  address: string;
  notes: string;
}
export interface PaymentMethod {
  id?: string | number;
  name: string;
  category: string;
  isDefault: boolean;
  provider?: string;
  qrisString?: string;
  accountName?: string;
  accountNumber?: string;
  bankName?: string;
  iconName?: string;
  sortOrder?: number;
  outletId?: string | number;
}
export interface Transaction {
  id?: string | number;
  subtotal: number;
  discountType: string | null;
  discountValue: number;
  discountAmount: number;
  taxAndService?: number;
  taxAmount?: number;
  adminFee?: number;
  total: number;
  paymentMethodId: string | number;
  paymentMethodName?: string | null;
  paymentAmount: number;
  payments?: any[];
  change: number;
  profit: number;
  date: Date | string;
  receiptNumber: string;
  status: 'lunas' | 'belum lunas' | 'batal' | 'partial' | string;
  cashierName?: string;
  orderNumber?: string;
  customerName?: string;
  tableNumber?: string;
  remarks?: string;
  openedAt?: Date | string;
  closedAt?: Date | string;
  outletId?: string | number;
  outletName?: string;
  source?: 'self_order' | string;
  kitchenStatus?: string | null;
  whatsapp?: string | null;
  paymentChannel?: 'kasir' | 'manual' | 'online';
  channel?: string | null;
  channelRef?: string | null;
  channelCommission?: number;
  queueNumber?: string | null;
  voucherCode?: string | null;
  voidedAt?: string;
  voidReason?: string;
  /** Dibawa dari aplikasi kasir sebelumnya, jadi tidak bisa diubah. */
  archived?: boolean;
  items?: any[];
}
export interface TransactionItemRecord {
  id?: string | number;
  transactionId: string | number;
  productId: string | number;
  productName: string;
  quantity: number;
  price: number;
  hpp: number;
  discountType: string | null;
  discountValue: number;
  discountAmount: number;
  subtotal: number;
  selectedVariants?: any[];
  notes?: string;
}
export interface Brand {
  id?: string | number;
  name: string;
  code?: string;
  color?: string;
  isActive?: boolean;
}
/** Tampilan kartu QR yang dicetak. */
export interface QrCardStyle {
  color: string;
  layout: 'bersih' | 'blok' | 'bingkai';
  heading: string;
  note: string;
  wifi: string;
}
export interface Outlet {
  qrCard?: QrCardStyle | null;
  id?: string | number;
  brandId?: string | null;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  isActive?: boolean;
  qrisString?: string;
  qrisProvider?: string;
  qrisAccountName?: string;
  createdAt?: string;
  kitchenEnabled?: boolean;
  selfOrderEnabled?: boolean;
  selfOrderOpen?: boolean;
  tables?: string[];
  tableAreas?: string[];
  deliveryMode?: 'diantar' | 'ambil';
  splitBillEnabled?: boolean;
  selfOrderTheme?: string;
  serviceMode?: ServiceMode;
  channels?: ChannelSettings;
  latitude?: number | null;
  longitude?: number | null;
  /** Jarak terjauh absen dari titik outlet dalam meter. 0 berarti tidak diperiksa. */
  attendanceRadius?: number | null;
  attendancePhoto?: boolean | null;
  /** Target omzet per bulan. Kosong berarti tidak memakai target. */
  salesTarget?: number | null;
  /** Hari pertama dan terakhir penjualan yang dibawa dari aplikasi kasir sebelumnya. */
  archiveFrom?: string | null;
  archiveUntil?: string | null;
  /** Nomor WhatsApp di self order: tidak diminta, boleh diisi, atau wajib. */ askWhatsapp?:
    'tidak' | 'opsional' | 'wajib';
}
export interface StoreSettings {
  id?: string | number;
  /** Nama akun Instagram tanpa @. */ instagram?: string;
  storeName: string;
  address: string;
  phone: string;
  receiptFooter: string;
  receiptFooterImg?: string;
  onboardingDone: boolean;
  themeColor?: string;
  logo?: string;
  tables?: string[];
  enableTax?: boolean;
  taxPercentage?: number;
  /** Nama pajak di struk dan laporan. */ taxName?: string;
  enableAdminFee?: boolean;
  adminFeeValue?: number;
  customerUrl?: string;
}
export interface Banner {
  id?: string | number;
  title?: string;
  imageUrl?: string;
  isActive?: boolean;
  order?: number;
  outletId?: string | null;
  [field: string]: any;
}
export interface Voucher {
  id?: string | number;
  code: string;
  type: string;
  value: number;
  isActive: boolean;
  applicableProductIds?: (string | number)[];
  validUntil: Date | string | null;
  /** Ditampilkan ke pelanggan di self order tanpa perlu mengetik kode. */ showInCustomerApp?: boolean;
  title?: string | null;
  description?: string | null;
  photo?: string | null;
  color?: string | null;
  validFrom?: Date | string | null;
  minSpend?: number | null;
  maxDiscount?: number | null;
}

// ── Table name mapping (camelCase → snake_case) ──────────────
const TABLE_MAP: Record<string, string> = {
  categories: 'categories',
  products: 'products',
  suppliers: 'suppliers',
  stockIns: 'stock_ins',
  stockOuts: 'stock_outs',
  hppHistory: 'hpp_history',
  paymentMethods: 'payment_methods',
  transactions: 'transactions',
  transactionItems: 'transaction_items',
  storeSettings: 'store_settings',
  vouchers: 'vouchers',
  expenseCategories: 'expense_categories',
  expenses: 'expenses',
  customers: 'customers',
  outlets: 'outlets',
  stockOpnames: 'stock_opnames',
  brands: 'brands',
  shifts: 'shifts',
  banners: 'banners',
  ingredients: 'ingredients',
  ingredientMoves: 'ingredient_moves',
  recipes: 'recipes',
  priceRules: 'price_rules',
  stockTransfers: 'stock_transfers',
  receivables: 'receivables',
  employees: 'employees',
  employeePay: 'employee_pay',
  recurringBills: 'recurring_bills',
};

/** Data milik outlet: akun kasir hanya memuat outlet yang sedang dibuka. */
const OUTLET_TABLES = new Set([
  'expenses',
  'stock_ins',
  'stock_outs',
  'stock_opnames',
  'ingredient_moves',
  'receivables',
  'employees',
]);

const tableOf = (name: string) => TABLE_MAP[name] ?? name;

// ── Converters ────────────────────────────────────────────────
const mapSnakeToCamel = (obj: any): any => {
  if (obj === undefined || obj === null) return obj;
  if (typeof obj !== 'object') return obj;
  if (obj instanceof Date || typeof obj.toDate === 'function') return obj;
  if (Array.isArray(obj)) return obj.map(mapSnakeToCamel);
  const out: any = {};
  for (const [key, value] of Object.entries(obj)) {
    const camelKey = key.replace(/_([a-z])/g, (_, l) => l.toUpperCase());
    out[camelKey] = mapSnakeToCamel(value);
  }
  return out;
};

const mapCamelToSnake = (obj: any): any => {
  if (obj === undefined) return null;
  if (obj === null) return null;
  if (typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) return obj.map(mapCamelToSnake);
  const out: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    const snakeKey = key.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
    out[snakeKey] = mapCamelToSnake(value);
  }
  return out;
};

export const fromDb = mapSnakeToCamel;
export const toDb = mapCamelToSnake;

// ══════════════════════════════════════════════════════════
//  Membaca data
// ══════════════════════════════════════════════════════════

/** Isi koleksi yang selalu terbaru. Tanpa internet, isinya dari penyimpanan perangkat. */
export function useDbQuery<T = any>(name: string): T[] {
  return useDbTable<T>(name).rows;
}

export function useDbTable<T = any>(
  name: string,
): { rows: T[]; loading: boolean } {
  const table = tableOf(name);
  const scope = useOutletScope();
  const outletId = scope && OUTLET_TABLES.has(table) ? scope : null;
  const key = liveKey(table, outletId);
  const subscribe = useCallback(
    (listener: () => void) => watch(table, outletId, mapSnakeToCamel, listener),
    [table, outletId],
  );
  const all = useSyncExternalStore(subscribe, () => liveRows(key));
  const ready = useSyncExternalStore(subscribe, () => liveReady(key));
  // Kasir hanya melihat outlet yang sedang dibuka.
  const rows = useMemo(
    () =>
      scope && table === 'outlets'
        ? all.filter((o) => String(o.id) === scope)
        : all,
    [all, scope, table],
  );
  return { rows: rows as T[], loading: !ready };
}

/** Sekali baca, untuk impor dan ekspor. */
export async function dbFetch<T = any>(name: string): Promise<T[]> {
  const snap = await getDocs(collection(db, tableOf(name)));
  return snap.docs.map((d) => mapSnakeToCamel({ ...d.data(), id: d.id }) as T);
}

// ══════════════════════════════════════════════════════════
//  Menulis data. Aman tanpa internet: Firestore mengantre dan mengirimnya sendiri.
// ══════════════════════════════════════════════════════════

export async function dbInsert(name: string, data: any): Promise<string> {
  const id = data?.id ? String(data.id) : crypto.randomUUID();
  await settle(
    setDoc(doc(db, tableOf(name), id), { ...mapCamelToSnake(data), id }),
  );
  return id;
}

export async function dbUpdate(
  name: string,
  id: number | string,
  data: any,
): Promise<void> {
  const table = tableOf(name);
  const patch = mapCamelToSnake(data);
  // Stok dikirim sebagai selisih supaya penjualan dari perangkat lain tidak tertimpa.
  if (table === 'products' && typeof patch.stock === 'number') {
    const known = liveDoc(table, String(id));
    if (known)
      patch.stock = increment(patch.stock - (Number(known.stock) || 0));
  }
  await settle(updateDoc(doc(db, table, String(id)), patch));
}

export async function dbDelete(
  name: string,
  id: number | string,
): Promise<void> {
  await settle(deleteDoc(doc(db, tableOf(name), String(id))));
}

/** Banyak perubahan dalam kelompok kecil. Tiap kelompok masuk semua atau gagal semua. */
export async function dbWriteMany(
  name: string,
  changes: { id?: string | number; data: any; create?: boolean }[],
): Promise<void> {
  const table = tableOf(name);
  for (let i = 0; i < changes.length; i += 400) {
    const batch = writeBatch(db);
    for (const { id, data, create } of changes.slice(i, i + 400)) {
      const key = id ? String(id) : crypto.randomUUID();
      const ref = doc(db, table, key);
      if (create || !id) batch.set(ref, { ...mapCamelToSnake(data), id: key });
      else batch.update(ref, mapCamelToSnake(data));
    }
    await settle(batch.commit());
  }
}

/** Unggah gambar ke Cloudinary dan kembalikan alamatnya. */
export const dbUploadFile = uploadToCloudinary;
