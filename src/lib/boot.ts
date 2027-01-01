const OPENED = 'moora_opened';
/** Animasi logo di splash.svg selesai sekitar 3 detik setelah halaman dibuka. */
const ANIMATION_MS = 3_000;

/** Menutup layar pembuka. Animasinya diputar utuh sekali saat aplikasi dibuka, tidak saat halaman dimuat ulang. */
export function closeBoot() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  const again =
    sessionStorage.getItem(OPENED) ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  sessionStorage.setItem(OPENED, '1');
  const close = () => {
    boot.classList.add('tutup');
    setTimeout(() => boot.remove(), 250);
  };
  boot.onclick = close;
  setTimeout(close, again ? 0 : Math.max(0, ANIMATION_MS - performance.now()));
}
