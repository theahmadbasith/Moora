import {
  Barcode,
  Bike,
  Boxes,
  CalendarClock,
  CalendarSync,
  ChartColumn,
  ChartNoAxesCombined,
  ChefHat,
  Clock,
  FileText,
  Grid3x3,
  HandCoins,
  History,
  House,
  IdCard,
  Image,
  Landmark,
  Milk,
  Package,
  QrCode,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Store,
  Ticket,
  type LucideIcon,
  UserCog,
  Users,
  Wallet,
  Warehouse,
} from 'lucide-react';
import type { Module } from '@/domain/roles';
import { useModuleAccess } from '@/data/features';
import { usePermissions } from '@/hooks/use-permissions';

export interface NavItem {
  path: string;
  label: string;
  note: string;
  icon: LucideIcon;
  modules: Module[];
}
export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

/** Satu-satunya daftar menu: dipakai sidebar, menu mendatar, dan judul halaman. */
export const NAV: NavGroup[] = [
  {
    label: 'Beranda',
    icon: House,
    items: [
      {
        path: '/admin',
        label: 'Beranda',
        note: 'Ringkasan penjualan',
        icon: House,
        modules: ['dashboard'],
      },
    ],
  },
  {
    label: 'Penjualan',
    icon: ChartColumn,
    items: [
      {
        path: '/admin/cashier',
        label: 'Kasir',
        note: 'Catat transaksi penjualan',
        icon: ShoppingCart,
        modules: ['cashier'],
      },
      {
        path: '/admin/orders',
        label: 'Pesanan Aktif',
        note: 'Pesanan yang belum dibayar atau belum diserahkan',
        icon: Clock,
        modules: ['activeOrders'],
      },
      {
        path: '/admin/kitchen',
        label: 'Dapur',
        note: 'Papan pesanan yang sedang disiapkan',
        icon: ChefHat,
        modules: ['kitchen'],
      },
      {
        path: '/admin/qris',
        label: 'QRIS Dinamis',
        note: 'Ubah QRIS statis menjadi QRIS dengan nominal',
        icon: QrCode,
        modules: ['qris'],
      },
      {
        path: '/admin/shifts',
        label: 'Shift & Kas',
        note: 'Buka dan tutup shift dengan hitung uang laci',
        icon: Wallet,
        modules: ['shifts'],
      },
      {
        path: '/admin/history',
        label: 'Riwayat Transaksi',
        note: 'Daftar transaksi yang sudah tercatat',
        icon: History,
        modules: ['history'],
      },
      {
        path: '/admin/customers',
        label: 'Pelanggan',
        note: 'Riwayat belanja pelanggan',
        icon: Users,
        modules: ['customers'],
      },
      {
        path: '/admin/receivables',
        label: 'Piutang',
        note: 'Nota belum lunas, jatuh tempo, dan pembayarannya',
        icon: HandCoins,
        modules: ['receivables'],
      },
      {
        path: '/admin/vouchers',
        label: 'Voucher Diskon',
        note: 'Atur diskon dan potongan harga',
        icon: Ticket,
        modules: ['marketing'],
      },
      {
        path: '/admin/price-rules',
        label: 'Harga Terjadwal',
        note: 'Harga khusus pada tanggal, hari, dan jam tertentu',
        icon: CalendarClock,
        modules: ['marketing'],
      },
    ],
  },
  {
    label: 'Self Order',
    icon: Smartphone,
    items: [
      {
        path: '/admin/self-order/tables',
        label: 'Meja & QR',
        note: 'Kelola area, meja, dan QR pemesanan tiap meja',
        icon: Grid3x3,
        modules: ['selfOrder'],
      },
      {
        path: '/admin/self-order/banners',
        label: 'Banner Promo',
        note: 'Desain banner di halaman self order',
        icon: Image,
        modules: ['selfOrder'],
      },
      {
        path: '/admin/self-order/settings',
        label: 'Pengaturan Self Order',
        note: 'Buka tutup, pengantaran, split bill, dan tema',
        icon: SlidersHorizontal,
        modules: ['selfOrder'],
      },
    ],
  },
  {
    label: 'Inventori',
    icon: Warehouse,
    items: [
      {
        path: '/admin/products',
        label: 'Daftar Produk',
        note: 'Kelola produk, varian, harga, dan HPP',
        icon: Package,
        modules: ['products'],
      },
      {
        path: '/admin/online-prices',
        label: 'Harga Ojek Online',
        note: 'Harga tiap menu di GoFood, GrabFood, dan ShopeeFood',
        icon: Bike,
        modules: ['outlets'],
      },
      {
        path: '/admin/inventory',
        label: 'Manajemen Stok',
        note: 'Stok masuk, keluar, opname, dan supplier',
        icon: Boxes,
        modules: ['stockIn', 'stockOut', 'stockOpname', 'suppliers'],
      },
      {
        path: '/admin/ingredients',
        label: 'Bahan & Resep',
        note: 'Sisa bahan baku dan biaya tiap menu',
        icon: Milk,
        modules: ['stockIn'],
      },
      {
        path: '/admin/barcode',
        label: 'Cetak Barcode',
        note: 'Buat dan cetak label produk',
        icon: Barcode,
        modules: ['tools'],
      },
    ],
  },
  {
    label: 'Outlet & Akun',
    icon: Store,
    items: [
      {
        path: '/admin/outlets',
        label: 'Merek & Outlet',
        note: 'Atur outlet, akun login, menu, harga, dan stoknya',
        icon: Store,
        modules: ['outlets'],
      },
      {
        path: '/admin/accounts',
        label: 'Akun',
        note: 'Kelola akun dan hak akses tiap outlet',
        icon: UserCog,
        modules: ['accounts'],
      },
      {
        path: '/admin/staff',
        label: 'Karyawan',
        note: 'Absensi, gaji, dan komisi',
        icon: IdCard,
        modules: ['attendance', 'staff'],
      },
    ],
  },
  {
    label: 'Keuangan',
    icon: Landmark,
    items: [
      {
        path: '/admin/expenses',
        label: 'Pengeluaran',
        note: 'Catat biaya operasional',
        icon: Wallet,
        modules: ['expenses'],
      },
      {
        path: '/admin/bills',
        label: 'Tagihan Rutin',
        note: 'Sewa, listrik, dan biaya lain yang berulang',
        icon: CalendarSync,
        modules: ['expenses'],
      },
      {
        path: '/admin/reports',
        label: 'Laporan Bisnis',
        note: 'Penjualan, pajak, ojek online, promo, dan stok',
        icon: FileText,
        modules: ['reports'],
      },
      {
        path: '/admin/analysis',
        label: 'Analisa Laporan',
        note: 'Waktu ramai, produk, outlet, dan perputaran stok',
        icon: ChartNoAxesCombined,
        modules: ['reports'],
      },
    ],
  },
  {
    label: 'Pengaturan',
    icon: Settings,
    items: [
      {
        path: '/admin/settings',
        label: 'Pengaturan',
        note: 'Toko, fitur outlet, struk, printer, dan pembayaran',
        icon: Settings,
        modules: ['settings'],
      },
    ],
  },
];

export const isActivePath = (item: string, path: string) =>
  item === '/admin'
    ? path.replace(/\/$/, '') === item
    : path === item || path.startsWith(`${item}/`);

export const findNavItem = (path: string): NavItem | undefined =>
  NAV.flatMap((group) => group.items).find((item) =>
    isActivePath(item.path, path),
  );

/** Menu yang boleh dibuka peran ini. Peran dengan sedikit menu mendapat daftar datar, tanpa kelompok. */
export function useNavGroups(): NavGroup[] {
  const { isOwner, isAdmin } = usePermissions();
  const canOpen = useModuleAccess();
  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.modules.some(canOpen)),
  })).filter((group) => group.items.length);
  if (isOwner || isAdmin || groups.length > 4) return groups;
  return groups.flatMap((group) =>
    group.items.map((item) => ({
      label: item.label,
      icon: item.icon,
      items: [item],
    })),
  );
}
