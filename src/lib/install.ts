import { useSyncExternalStore } from 'react';
import { isTauri } from './native';

/** Chrome dan Edge mengirim kejadian ini hanya bila web bisa dipasang dan belum terpasang. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
/** `siap`: bisa dipasang sekali ketuk. `manual`: Safari di iPhone dan iPad, dipasang lewat menu Bagikan. */
export type InstallWay = 'siap' | 'manual' | null;

const STANDALONE =
  '(display-mode: standalone), (display-mode: window-controls-overlay)';
let offer: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

const isApple = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const isInstalled = (): boolean =>
  installed ||
  matchMedia(STANDALONE).matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export function installWay(): InstallWay {
  if (isTauri() || isInstalled()) return null;
  if (offer) return 'siap';
  return isApple() ? 'manual' : null;
}

/** Menampilkan dialog pasang dari browser. Tawarannya hanya bisa dipakai sekali. */
export async function installWeb(): Promise<void> {
  const current = offer;
  if (!current) return;
  offer = null;
  await current.prompt();
  const { outcome } = await current.userChoice;
  if (outcome === 'accepted') installed = true;
  changed();
}

const OFFLINE_DELAY_MS = 10_000;
/** Dipanggil sebelum React mulai, karena tawaran dari browser bisa datang lebih dulu. */
export function startWebApp(): void {
  if (isTauri()) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    installed = true;
    changed();
  });
  matchMedia(STANDALONE).addEventListener('change', changed);
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const save = () =>
    navigator.serviceWorker
      .register('/kabar-sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => registration.active?.postMessage('simpan'))
      .catch((e) => console.warn('[web] tanpa mode offline:', e.message));
  // Berkas offline diunduh setelah halaman pertama selesai, supaya tidak berebut jaringan dengannya.
  window.addEventListener('load', () => setTimeout(save, OFFLINE_DELAY_MS));
}

export const useInstallWay = (): InstallWay =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, installWay);
