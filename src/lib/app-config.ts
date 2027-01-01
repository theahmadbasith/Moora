/** Pilihan tampilan per perangkat: bahasa, mode tema, dan tata letak. */
import { useSyncExternalStore } from 'react';

export type Language = 'id' | 'en';
type ThemeMode = 'light' | 'dark';

export interface AppConfig {
  language: Language;
  theme: ThemeMode;
  navLayout: 'vertical' | 'horizontal';
  /** Warna sidebar: mengikuti warna toko, atau putih. */
  sidebar: 'brand' | 'light';
  contentLayout: 'full' | 'boxed';
  /** Layar tetap menyala, atau padam sesuai pengaturan perangkat. */
  screen: 'on' | 'auto';
}

export const DEFAULT_CONFIG: AppConfig = {
  language: 'id',
  theme: 'light',
  navLayout: 'vertical',
  sidebar: 'brand',
  contentLayout: 'full',
  screen: 'on',
};

// Kunci ini juga dibaca skrip awal di index.html agar tema tidak berkedip saat dibuka.
const KEY = 'moora-config';
const listeners = new Set<() => void>();
const pick = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T => (allowed.includes(value as T) ? (value as T) : fallback);

function load(): AppConfig {
  let raw: Partial<AppConfig> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {};
  } catch {
    /* isi rusak: pakai bawaan */
  }
  // `moora-theme` adalah kunci versi lama.
  const legacy =
    localStorage.getItem('moora-theme') === 'dark'
      ? 'dark'
      : DEFAULT_CONFIG.theme;
  return {
    language: pick(raw.language, ['id', 'en'], DEFAULT_CONFIG.language),
    theme: pick(raw.theme, ['light', 'dark'], legacy),
    navLayout: pick(
      raw.navLayout,
      ['vertical', 'horizontal'],
      DEFAULT_CONFIG.navLayout,
    ),
    sidebar: pick(raw.sidebar, ['brand', 'light'], DEFAULT_CONFIG.sidebar),
    contentLayout: pick(
      raw.contentLayout,
      ['full', 'boxed'],
      DEFAULT_CONFIG.contentLayout,
    ),
    screen: pick(raw.screen, ['on', 'auto'], DEFAULT_CONFIG.screen),
  };
}

let current = load();

export function applyConfig() {
  const root = document.documentElement;
  root.classList.toggle('dark', current.theme === 'dark');
  root.lang = current.language;
}

export function updateConfig(patch: Partial<AppConfig>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  applyConfig();
  listeners.forEach((listener) => listener());
}

export const readConfig = () => current;

export function useAppConfig(): AppConfig {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, readConfig);
}
