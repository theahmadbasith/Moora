/** Peran dan hak akses. Satu-satunya sumber aturan akses di sisi aplikasi; firestore.rules menegakkannya di server. */
export type Role = 'owner' | 'admin' | 'kasir' | 'dapur';
export type Action = 'view' | 'edit';

const MODULES = [
  'dashboard',
  'cashier',
  'activeOrders',
  'kitchen',
  'history',
  'products',
  'categories',
  'suppliers',
  'stockIn',
  'stockOut',
  'stockOpname',
  'marketing',
  'tools',
  'qris',
  'reports',
  'selfOrder',
  'settings',
  'expenses',
  'customers',
  'outlets',
  'accounts',
  'shifts',
  'receivables',
  'attendance',
  'staff',
] as const;
export type Module = (typeof MODULES)[number];

export type Access = Partial<Record<Module, Action>>;
/** Hak akses per outlet. Owner memakai satu kunci `*` karena melihat semua outlet. */
export type AccessMap = Record<string, Access>;
export const ALL = '*';

const ROLE_ALIASES = new Map<string, Role>([
  ['owner', 'owner'],
  ['superadmin', 'owner'],
  ['admin', 'admin'],
  ['kasir', 'kasir'],
  ['dapur', 'dapur'],
  // Peran lama yang masih tersimpan di data pengguna.
  ['outlet', 'kasir'],
  ['user', 'kasir'],
]);

/** Peran tak dikenal menghasilkan null agar akses ditolak, bukan ditebak. */
export function normalizeRole(raw: unknown): Role | null {
  return typeof raw === 'string'
    ? (ROLE_ALIASES.get(raw.trim().toLowerCase()) ?? null)
    : null;
}

export interface Feature {
  id: string;
  label: string;
  note: string;
  modules: Module[];
  actions: Action[];
  preset: Action | null;
}

const feature = (
  id: string,
  label: string,
  note: string,
  modules: Module[],
  actions: Action[],
  preset: Action | null,
): Feature => ({ id, label, note, modules, actions, preset });
const BOTH: Action[] = ['view', 'edit'];

/** Fitur yang bisa dicentang admin, per peran. Urutannya mengikuti menu. */
export const FEATURES: Record<'owner' | 'kasir', Feature[]> = {
  owner: [
    feature(
      'dashboard',
      'Beranda',
      'Ringkasan penjualan semua outlet',
      ['dashboard'],
      ['view'],
      'view',
    ),
    feature(
      'history',
      'Riwayat transaksi',
      'Ubah: membatalkan transaksi lunas',
      ['history'],
      BOTH,
      'view',
    ),
    feature(
      'shifts',
      'Shift & kas',
      'Buka dan tutup shift',
      ['shifts'],
      BOTH,
      'view',
    ),
    feature(
      'customers',
      'Pelanggan',
      'Riwayat belanja pelanggan',
      ['customers'],
      BOTH,
      'view',
    ),
    feature(
      'receivables',
      'Piutang',
      'Nota belum lunas dan pembayarannya',
      ['receivables'],
      BOTH,
      'view',
    ),
    feature(
      'marketing',
      'Voucher diskon',
      'Atur diskon',
      ['marketing'],
      BOTH,
      'view',
    ),
    feature(
      'products',
      'Produk & kategori',
      'Katalog, harga, dan HPP',
      ['products', 'categories'],
      BOTH,
      'view',
    ),
    feature(
      'stock',
      'Stok & supplier',
      'Stok masuk, keluar, dan opname',
      ['stockIn', 'stockOut', 'stockOpname', 'suppliers'],
      BOTH,
      'view',
    ),
    feature(
      'tools',
      'Cetak barcode',
      'Label produk',
      ['tools'],
      ['view'],
      null,
    ),
    feature(
      'selfOrder',
      'Self order',
      'Meja, QR, banner, dan pengaturan',
      ['selfOrder'],
      BOTH,
      'view',
    ),
    feature(
      'outlets',
      'Merek & outlet',
      'Daftar outlet',
      ['outlets'],
      ['view'],
      'view',
    ),
    feature('accounts', 'Akun', 'Daftar akun', ['accounts'], ['view'], 'view'),
    feature(
      'attendance',
      'Absensi karyawan',
      'Kehadiran semua outlet',
      ['attendance'],
      BOTH,
      'view',
    ),
    feature(
      'staff',
      'Karyawan & gaji',
      'Data karyawan, gaji, dan komisi',
      ['staff'],
      BOTH,
      'view',
    ),
    feature(
      'expenses',
      'Pengeluaran',
      'Biaya operasional',
      ['expenses'],
      BOTH,
      'edit',
    ),
    feature(
      'reports',
      'Laporan bisnis',
      'Laba, penjualan, dan stok',
      ['reports'],
      ['view'],
      'view',
    ),
    feature(
      'settings',
      'Pengaturan',
      'Toko, struk, dan pembayaran',
      ['settings'],
      ['view'],
      'view',
    ),
  ],
  kasir: [
    feature(
      'cashier',
      'Kasir',
      'Mencatat dan membayar pesanan',
      ['cashier'],
      ['edit'],
      'edit',
    ),
    feature(
      'activeOrders',
      'Pesanan aktif',
      'Ubah: menerima pembayaran dan membatalkan',
      ['activeOrders'],
      BOTH,
      'edit',
    ),
    feature(
      'kitchen',
      'Dapur',
      'Hanya tampil jika fitur dapur outlet aktif',
      ['kitchen'],
      ['edit'],
      null,
    ),
    feature(
      'shifts',
      'Shift & kas',
      'Buka dan tutup shift',
      ['shifts'],
      ['edit'],
      'edit',
    ),
    feature(
      'history',
      'Riwayat transaksi',
      'Ubah: membatalkan transaksi lunas',
      ['history'],
      BOTH,
      'view',
    ),
    feature(
      'customers',
      'Pelanggan',
      'Riwayat belanja pelanggan',
      ['customers'],
      BOTH,
      'edit',
    ),
    feature(
      'receivables',
      'Piutang',
      'Nota belum lunas outlet ini',
      ['receivables'],
      BOTH,
      null,
    ),
    feature(
      'attendance',
      'Absensi karyawan',
      'Mencatat masuk dan pulang',
      ['attendance'],
      BOTH,
      'edit',
    ),
    feature(
      'qris',
      'QRIS dinamis',
      'Membuat QRIS dengan nominal',
      ['qris'],
      ['view'],
      'view',
    ),
    feature(
      'dashboard',
      'Beranda',
      'Ringkasan penjualan outlet ini',
      ['dashboard'],
      ['view'],
      null,
    ),
    feature(
      'products',
      'Produk & kategori',
      'Ubah: berlaku di katalog merek',
      ['products', 'categories'],
      BOTH,
      null,
    ),
    feature(
      'stock',
      'Stok & supplier',
      'Stok masuk, keluar, dan opname outlet ini',
      ['stockIn', 'stockOut', 'stockOpname', 'suppliers'],
      BOTH,
      null,
    ),
    feature(
      'tools',
      'Cetak barcode',
      'Label produk',
      ['tools'],
      ['view'],
      null,
    ),
    feature(
      'marketing',
      'Voucher diskon',
      'Atur diskon',
      ['marketing'],
      BOTH,
      null,
    ),
    feature(
      'selfOrder',
      'Self order',
      'Meja, QR, dan banner outlet ini',
      ['selfOrder'],
      BOTH,
      null,
    ),
    feature(
      'expenses',
      'Pengeluaran',
      'Biaya operasional outlet ini',
      ['expenses'],
      BOTH,
      null,
    ),
    feature(
      'reports',
      'Laporan bisnis',
      'Laporan outlet ini',
      ['reports'],
      ['view'],
      null,
    ),
  ],
};

export const featureAction = (
  access: Access | undefined,
  f: Feature,
): Action | null => access?.[f.modules[0]] ?? null;

export function withFeature(
  access: Access,
  f: Feature,
  action: Action | null,
): Access {
  const next = { ...access };
  for (const m of f.modules) {
    if (action) next[m] = action;
    else delete next[m];
  }
  return next;
}

export function presetAccess(role: Role): Access {
  if (role === 'dapur') return { kitchen: 'edit' };
  if (role === 'admin') return {};
  return FEATURES[role].reduce(
    (access, f) => withFeature(access, f, f.preset),
    {} as Access,
  );
}

/** Hanya fitur yang memang boleh diberikan ke peran ini yang tersimpan. */
export function cleanAccess(
  role: Role,
  scopes: string[],
  map: AccessMap,
): AccessMap {
  const out: AccessMap = {};
  for (const scope of role === 'admin'
    ? []
    : role === 'owner'
      ? [ALL]
      : scopes) {
    if (role === 'dapur') {
      out[scope] = presetAccess(role);
      continue;
    }
    const source = map[scope] ?? presetAccess(role);
    out[scope] = FEATURES[role].reduce((access, f) => {
      const action = featureAction(source, f);
      return withFeature(
        access,
        f,
        action && (f.actions.includes(action) ? action : f.actions[0]),
      );
    }, {} as Access);
  }
  return out;
}

/** Gabungan semua outlet, misalnya `products:edit`. Dipakai aturan database untuk data yang tidak terikat outlet. */
export function grantList(map: AccessMap): string[] {
  const grants = new Set<string>();
  for (const access of Object.values(map)) {
    for (const [module, action] of Object.entries(access)) {
      grants.add(`${module}:view`);
      if (action === 'edit') grants.add(`${module}:edit`);
    }
  }
  return [...grants].sort();
}

export interface Who {
  role: Role | null;
  outletId?: string | null;
  access?: AccessMap;
}

export function can(
  { role, outletId, access }: Who,
  module: Module,
  action: Action,
): boolean {
  if (!role) return false;
  if (role === 'admin') return true;
  // Printer dan info aplikasi tersimpan di perangkat; penyaringnya ada di halaman Pengaturan.
  if (module === 'settings' && role !== 'owner') return action === 'view';
  const scope = role === 'owner' ? ALL : outletId;
  const granted = scope ? access?.[scope]?.[module] : undefined;
  return granted === 'edit' || (granted === 'view' && action === 'view');
}

const HOMES: [Module, string][] = [
  ['cashier', '/admin/cashier'],
  ['dashboard', '/admin'],
  ['activeOrders', '/admin/orders'],
  ['kitchen', '/admin/kitchen'],
  ['history', '/admin/history'],
  ['reports', '/admin/reports'],
  ['products', '/admin/products'],
  ['stockIn', '/admin/inventory'],
  ['expenses', '/admin/expenses'],
  ['shifts', '/admin/shifts'],
  ['customers', '/admin/customers'],
  ['receivables', '/admin/receivables'],
  ['attendance', '/admin/staff'],
];

export function homePath(who: Who): string {
  if (!who.role) return '/login';
  if (who.role === 'admin') return '/admin';
  return (
    HOMES.find(([module]) => can(who, module, 'view'))?.[1] ?? '/admin/settings'
  );
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  kasir: 'Kasir',
  dapur: 'Dapur',
};
/** Peran yang bekerja di outlet tertentu. */
export const isOutletRole = (role: Role | null): boolean =>
  role === 'kasir' || role === 'dapur';
