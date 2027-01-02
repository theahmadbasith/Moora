import { useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_HUE,
  primaryHex,
  splashHex,
  themeOf,
  themeVariables,
} from '@/domain/theme';
import { useAppConfig } from '@/lib/app-config';
import { applyNativeTheme } from '@/lib/native';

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

// Perangkat yang sudah menyimpan temanya sebelum versi ini ikut mendapat layar pembuka berwarna sama.
if (globalThis.localStorage?.getItem(KEY)) window.MooraNative?.setSplash?.(hue);

/** Warna tema yang sedang dipakai, untuk kode di luar komponen seperti kertas laporan. */
export const currentHue = (): string => hue;

/** Menyimpan warna tema di perangkat ini dan langsung memakainya. */
export function rememberHue(next: string) {
  const known = themeOf(next).hue;
  window.MooraNative?.setSplash?.(known);
  localStorage.setItem(
    KEY,
    JSON.stringify({
      hue: known,
      splash: splashHex(known),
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

/** Dipasang sekali di App: menyamakan semua warna, status bar, dan navbar dengan tema di perangkat ini. */
export function useThemeColor() {
  const dark = useAppConfig().theme === 'dark';
  const active = useThemeHue();
  useEffect(() => applyThemeColor(active, dark), [active, dark]);
}
