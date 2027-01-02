import { useEffect } from 'react';
import { askPermission, permissionState } from '@/lib/notify';
import {
  announceUpdate,
  checkForUpdate,
  resumeUpdate,
  updateTarget,
} from '@/lib/updates';

/** Tablet kasir menyala seharian tanpa pernah ditutup, jadi waktunya diperiksa berkala. */
const LOOK_EVERY_MS = 15 * 60_000;
const ASKED_KEY = 'moora_izin_notifikasi_ditanya';

/** Tanpa izin ini kabar versi baru tidak pernah terlihat saat aplikasi ditutup. Ditanyakan satu kali saja. */
async function askOnce() {
  if (localStorage.getItem(ASKED_KEY)) return;
  if ((await permissionState()) === 'belum') await askPermission();
  localStorage.setItem(ASKED_KEY, '1');
}

/** Mencari versi baru selama aplikasi terbuka, lalu mengabarkannya sebagai notifikasi perangkat. */
export function useUpdateWatch() {
  useEffect(() => {
    if (!updateTarget()) return;
    const look = async () => {
      if (await checkForUpdate(true)) await announceUpdate();
    };
    const onVisible = () => {
      if (document.hidden) return;
      void resumeUpdate();
      void look();
    };
    // Menunggu sebentar supaya tidak berebut jaringan dengan data kasir saat aplikasi baru dibuka.
    const first = setTimeout(() => void askOnce().then(look), 8_000);
    const timer = setInterval(() => void look(), LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
