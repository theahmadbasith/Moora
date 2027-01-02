import { useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_HUE,
  primaryHex,
  themeOf,
  themeVariables,
} from '@/domain/theme';
import { useAppConfig } from '@/lib/app-config';
import { applyNativeTheme } from '@/lib/native';
import { useDbTable, dbFetch, dbUpdate, type StoreSettings } from './db-hooks';

/**
 * Warna terakhir disimpan di perangkat bersama semua variabelnya. Skrip awal di index.html memasangnya sebelum
 * halaman digambar, jadi aplikasi tidak pernah tampil biru sekejap sebelum pengaturan toko termuat.
 */
const KEY = 'moora-tema';
const listeners = new Set<() => void>();

function saved(): string {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}').hue || DEFAULT_HUE;
  } catch {
    return DEFAULT_HUE;
  }
}
let hue = saved();

/** Warna tema yang sedang dipakai, untuk kode di luar komponen seperti kertas laporan. */
export const currentHue = (): string => hue;

function remember(next: string) {
  const known = themeOf(next).hue;
  localStorage.setItem(
    KEY,
    JSON.stringify({
      hue: known,
      light: themeVariables(known, false),
      dark: themeVariables(known, true),
    }),
  );
  if (known === hue) return;
  hue = known;
  listeners.forEach((listener) => listener());
}

/** Pilihan warna toko yang sedang dipakai. */
export const useThemeHue = (): string =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, currentHue);

/** Warna tema sebagai heksadesimal, mengikuti mode terang dan gelap bila diminta. */
export function useThemeHex(followMode = false): string {
  const dark = useAppConfig().theme === 'dark';
  return primaryHex(useThemeHue(), followMode && dark);
}

function applyThemeColor(next: string, dark: boolean) {
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(themeVariables(next, dark)))
    style.setProperty(name, value);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#0f172a' : '#ffffff');
  applyNativeTheme(dark);
}

/** Dipasang sekali di App: menyamakan semua warna, status bar, dan navbar dengan tema toko. */
export function useThemeColor() {
  const { rows, loading } = useDbTable<StoreSettings>('storeSettings');
  const stored = rows[0]?.themeColor;
  const dark = useAppConfig().theme === 'dark';
  const active = useThemeHue();
  useEffect(() => {
    // Sebelum login pengaturan toko belum boleh dibaca, jadi warna terakhir dipertahankan.
    if (!loading && rows.length) remember(stored ?? DEFAULT_HUE);
  }, [loading, rows.length, stored]);
  useEffect(() => applyThemeColor(active, dark), [active, dark]);
}

export async function setThemeColor(next: string) {
  remember(next);
  const [settings] = await dbFetch<StoreSettings>('storeSettings');
  if (settings?.id)
    await dbUpdate('store_settings', settings.id, { themeColor: next });
}
