import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { NavItem } from '@/app/layout/nav';
import {
  readWidget,
  widgetColors,
  type WidgetColors,
  type WidgetConfig,
} from '@/domain/widget';
import { callNative, hasNativeBridge } from '@/lib/native-bridge';

const KEY = 'moora_widget';
const listeners = new Set<() => void>();

function load(): WidgetConfig {
  try {
    return readWidget(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return readWidget(null);
  }
}
let config = load();

export const widgetConfig = (): WidgetConfig => config;
export function subscribeWidget(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function saveWidget(part: Partial<WidgetConfig>): void {
  config = readWidget({ ...config, ...part });
  localStorage.setItem(KEY, JSON.stringify(config));
  listeners.forEach((listener) => listener());
}

/** Nama pendek supaya muat di bawah ikon layar utama. */
const SHORT: Record<string, string> = {
  '/admin': 'Beranda',
  '/admin/cashier': 'Kasir',
  '/admin/orders': 'Pesanan',
  '/admin/kitchen': 'Dapur',
  '/admin/qris': 'QRIS',
  '/admin/shifts': 'Shift',
  '/admin/history': 'Riwayat',
  '/admin/vouchers': 'Voucher',
  '/admin/self-order/tables': 'Meja',
  '/admin/self-order/banners': 'Banner',
  '/admin/self-order/settings': 'Self Order',
  '/admin/products': 'Produk',
  '/admin/inventory': 'Stok',
  '/admin/ingredients': 'Bahan',
  '/admin/barcode': 'Barcode',
  '/admin/outlets': 'Outlet',
  '/admin/expenses': 'Biaya',
  '/admin/reports': 'Laporan',
  '/admin/analysis': 'Analisa',
  '/admin/online-prices': 'Harga Ojol',
};
export const shortLabel = (item: Pick<NavItem, 'path' | 'label'>): string =>
  SHORT[item.path] ?? item.label;

/** Cukup tajam untuk ikon besar saat widget ditarik lebar. */
const ICON_PX = 108;

/** Ikon menu digambar menjadi PNG karena widget Android tidak bisa menampilkan SVG dari halaman. */
async function iconPng(icon: NavItem['icon'], color: string): Promise<string> {
  const holder = document.createElement('div');
  const root = createRoot(holder);
  flushSync(() =>
    root.render(createElement(icon, { size: ICON_PX, color, strokeWidth: 2 })),
  );
  const svg = holder.innerHTML;
  root.unmount();
  const image = new Image(ICON_PX, ICON_PX);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ICON_PX;
  canvas.getContext('2d')!.drawImage(image, 0, 0, ICON_PX, ICON_PX);
  return canvas.toDataURL('image/png');
}

const argb = ({ background, chip, icon, text, soft }: WidgetColors) => ({
  background,
  chip,
  icon,
  text,
  soft,
});

/** Mengirim pilihan ke Android. Halaman yang tidak boleh dibuka akun ini tidak ikut dikirim. */
export async function sendWidget(
  items: NavItem[],
  hue: string,
  wanted: WidgetConfig = config,
): Promise<void> {
  if (!hasNativeBridge()) return;
  const colors = widgetColors(hue, wanted.look);
  const chosen = wanted.paths
    .map((path) => items.find((item) => item.path === path))
    .filter((item): item is NavItem => !!item);
  const sent = await Promise.all(
    chosen.map(async (item) => ({
      label: shortLabel(item),
      url: item.path,
      icon: await iconPng(item.icon, colors.icon),
    })),
  );
  await callNative('widget.save', {
    items: sent,
    showSales: wanted.showSales,
    colors: argb(colors),
  });
}

export interface WidgetSales {
  title: string;
  total: string;
  note: string;
  updated: string;
  /** Tanggal angkanya, supaya penjualan kemarin tidak tampil sebagai hari ini. */
  day: string;
  count: string;
  average: string;
}
export const sendWidgetSales = async (
  sales: WidgetSales | Record<string, never>,
): Promise<void> => {
  if (hasNativeBridge()) await callNative('widget.sales', { ...sales });
};

/** Dipanggil saat keluar supaya penjualan dan menu akun ini tidak tertinggal di layar utama. */
export const clearWidget = async (): Promise<void> => {
  if (hasNativeBridge())
    await callNative('widget.clear', {}, 3_000).catch(() => undefined);
};

export const pinWidget = (kind: 'menu' | 'penjualan'): Promise<boolean> =>
  callNative<boolean>('widget.pin', { kind });
export const installedWidgets = (): Promise<{
  menu: number;
  penjualan: number;
}> => callNative('widget.installed');
