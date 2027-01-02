import { windowBackground } from './native';

/** Animasi di splash.svg selesai 1,2 detik setelah jendela tampil, ditambah jeda supaya logonya sempat terbaca. */
const ANIMATION_MS = 1_600;

/** Halaman sudah tergambar. Android menutup layar pembukanya sendiri, Windows menutup yang ada di halaman ini. */
export function closeBoot() {
  window.MooraNative?.hideSplash?.();
  const boot = document.getElementById('boot');
  if (!boot) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const close = () => {
    boot.classList.add('tutup');
    setTimeout(() => {
      boot.remove();
      windowBackground(document.documentElement.classList.contains('dark'));
    }, 220);
  };
  boot.onclick = close;
  setTimeout(close, calm ? 0 : Math.max(0, ANIMATION_MS - performance.now()));
}
