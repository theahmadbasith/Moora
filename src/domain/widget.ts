/** Widget layar utama Android. Aturannya terpisah dari tampilan supaya bisa diuji tanpa perangkat. */
import { primaryHex, themeOf, hslToHex } from './theme';
import { jakartaDate } from './dates';

export type WidgetLook = 'terang' | 'gelap' | 'tema';
export interface WidgetConfig {
  /** Halaman yang dipilih, menurut urutan tampilnya. */
  paths: string[];
  /** Angka penjualan bisa dilihat siapa pun yang memegang perangkat, jadi bawaannya mati. */
  showSales: boolean;
  look: WidgetLook;
}

export const MAX_SHORTCUTS = 8;
export const DEFAULT_WIDGET: WidgetConfig = {
  paths: [
    '/admin/cashier',
    '/admin/orders',
    '/admin/kitchen',
    '/admin/history',
  ],
  showSales: false,
  look: 'tema',
};

/** Simpanan lama atau rusak tidak boleh membuat halaman pengaturan gagal dibuka. */
export function readWidget(raw: unknown): WidgetConfig {
  const row = (raw ?? {}) as Partial<WidgetConfig>;
  const paths = Array.isArray(row.paths)
    ? row.paths.filter(
        (path): path is string =>
          typeof path === 'string' && path.startsWith('/admin'),
      )
    : DEFAULT_WIDGET.paths;
  return {
    paths: [...new Set(paths)].slice(0, MAX_SHORTCUTS),
    showSales: row.showSales === true,
    look:
      row.look === 'terang' || row.look === 'gelap'
        ? row.look
        : DEFAULT_WIDGET.look,
  };
}

export function toggleShortcut(paths: string[], path: string): string[] {
  if (paths.includes(path)) return paths.filter((other) => other !== path);
  return paths.length >= MAX_SHORTCUTS ? paths : [...paths, path];
}

export function moveShortcut(
  paths: string[],
  path: string,
  step: -1 | 1,
): string[] {
  const from = paths.indexOf(path);
  const to = from + step;
  if (from < 0 || to < 0 || to >= paths.length) return paths;
  const next = [...paths];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export interface WidgetColors {
  background: string;
  chip: string;
  icon: string;
  text: string;
  soft: string;
}

/** Warna widget diturunkan dari tema toko. Peluncur tidak mengenal variabel CSS, jadi ditulis heksadesimal. */
export function widgetColors(hue: string, look: WidgetLook): WidgetColors {
  const [h, s, l] = themeOf(hue).light;
  if (look === 'tema')
    return {
      background: hslToHex([h, Math.min(s, 72), Math.min(l, 28)]),
      chip: hslToHex([h, Math.min(s, 62), Math.min(l, 28) + 10]),
      icon: '#ffffff',
      text: '#ffffff',
      soft: hslToHex([h, 40, 90]),
    };
  if (look === 'gelap')
    return {
      background: '#131c2e',
      chip: hslToHex([h, Math.min(s, 45), 24]),
      icon: hslToHex([h, Math.min(s, 85), 78]),
      text: '#f1f5f9',
      soft: '#a3b1c6',
    };
  return {
    background: '#ffffff',
    chip: hslToHex([h, Math.min(s, 75), 94]),
    icon: primaryHex(hue),
    text: '#0f172a',
    soft: '#55657d',
  };
}

interface Sold {
  status: string;
  total: number;
  createdAt?: string | Date | null;
}

/** Hanya penjualan lunas pada tanggal hari ini waktu Jakarta, walau aplikasinya menyala melewati tengah malam. */
export function salesToday(
  orders: Sold[],
  now = new Date(),
): { total: number; count: number } {
  const day = jakartaDate(now);
  let total = 0;
  let count = 0;
  for (const order of orders) {
    if (order.status !== 'lunas') continue;
    if (!order.createdAt || jakartaDate(new Date(order.createdAt)) !== day)
      continue;
    total += Number(order.total) || 0;
    count++;
  }
  return { total, count };
}
