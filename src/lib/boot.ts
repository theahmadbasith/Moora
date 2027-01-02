import { applyNativeTheme } from './native';

const OPENED = 'moora_opened';
/** Animasi logo di splash.svg selesai sekitar 2,3 detik setelah halaman dibuka. */
const ANIMATION_MS = 2_700;

/** Menutup layar pembuka aplikasi. Animasinya diputar utuh sekali saat aplikasi dibuka, tidak saat halaman dimuat ulang. */
export function closeBoot() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  const again =
    sessionStorage.getItem(OPENED) ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  sessionStorage.setItem(OPENED, '1');
  const close = () => {
    boot.classList.add('tutup');
    setTimeout(() => {
      boot.remove();
      applyNativeTheme(document.documentElement.classList.contains('dark'));
    }, 250);
  };
  boot.onclick = close;
  setTimeout(close, again ? 0 : Math.max(0, ANIMATION_MS - performance.now()));
}
