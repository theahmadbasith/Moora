import { useEffect } from 'react';
import { useDbQuery, dbFetch, dbUpdate, type StoreSettings } from './db-hooks';
import { useAppConfig } from '@/lib/app-config';
import { applyNativeTheme } from '@/lib/native';

const DEFAULT_HUE = '217';

/** `hue` adalah nilai yang tersimpan di store_settings.theme_color; jangan diubah agar pilihan lama tetap dikenali. */
export const THEME_COLORS = [
  { name: 'Biru', hue: '217', light: '220 68% 43%', dark: '217 85% 60%' },
  { name: 'Oranye', hue: '25', light: '21 90% 45%', dark: '25 95% 53%' },
  { name: 'Hijau', hue: '142', light: '142 72% 30%', dark: '142 65% 42%' },
  { name: 'Ungu', hue: '262', light: '262 75% 52%', dark: '262 83% 66%' },
  { name: 'Merah', hue: '0', light: '0 74% 48%', dark: '0 84% 60%' },
  { name: 'Pink', hue: '330', light: '333 71% 45%', dark: '330 81% 60%' },
  { name: 'Teal', hue: '172', light: '175 77% 26%', dark: '172 66% 40%' },
  { name: 'Kuning', hue: '45', light: '35 92% 33%', dark: '45 93% 40%' },
];

export function getThemeHSL(hue: string, dark = false) {
  const preset = THEME_COLORS.find(c => c.hue === hue) ?? THEME_COLORS[0];
  return dark ? preset.dark : preset.light;
}

/** Warna laporan cetak: dokumen selalu berlatar putih, jadi memakai varian terang. */
export function getPrintPalette(hue: string) {
  const [h, s, l] = getThemeHSL(hue).replace(/%/g, '').split(' ').map(Number);
  const hex = (saturation: number, lightness: number) => {
    const a = (saturation / 100) * Math.min(lightness / 100, 1 - lightness / 100);
    const channel = (n: number) => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (lightness / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1))).toString(16).padStart(2, '0');
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
  };
  return { primary: hex(s, l), dark: hex(s, Math.max(l - 15, 20)), light: hex(Math.max(s - 20, 20), Math.min(l + 30, 95)), text: '#ffffff' };
}

function applyThemeColor(hue: string, dark: boolean) {
  const hsl = getThemeHSL(hue, dark);
  document.documentElement.style.setProperty('--primary', hsl);
  document.documentElement.style.setProperty('--ring', hsl);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f172a' : '#ffffff');
  applyNativeTheme(dark);
}

/** Dipasang sekali di App: menyamakan warna utama, status bar, dan navbar dengan tema. */
export function useThemeColor() {
  const hue = useDbQuery<StoreSettings>('storeSettings')?.[0]?.themeColor ?? DEFAULT_HUE;
  const dark = useAppConfig().theme === 'dark';
  useEffect(() => applyThemeColor(hue, dark), [hue, dark]);
}

export async function setThemeColor(hue: string) {
  const [settings] = await dbFetch<StoreSettings>('storeSettings');
  if (settings?.id) await dbUpdate('store_settings', settings.id, { themeColor: hue });
}
