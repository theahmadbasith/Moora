/**
 * Tombol Back Android. Urutannya: tutup lapisan teratas, kembali ke halaman sebelumnya,
 * lalu keluar bila ditekan dua kali di halaman utama.
 */
import { useEffect, useRef } from 'react';

const closers: (() => void)[] = [];

/** Daftarkan lapisan yang bukan Dialog/Sheet Radix agar ikut tertutup oleh tombol Back dan Escape. */
export function useBackClose(open: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!open) return;
    const close = () => latest.current();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && closers[closers.length - 1] === close) close(); };
    closers.push(close);
    window.addEventListener('keydown', onKey);
    return () => {
      closers.splice(closers.indexOf(close), 1);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
}

const isOpen = (...roles: string[]) => !!document.querySelector(roles.map(r => `[role="${r}"][data-state="open"]`).join(','));

function pressEscape(): true {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return true;
}

/** true bila ada lapisan yang ditutup. Menu dan pilihan selalu berada paling atas. */
export function closeTopLayer(): boolean {
  if (isOpen('menu', 'listbox')) return pressEscape();
  if (closers.length) { closers[closers.length - 1](); return true; }
  return isOpen('dialog', 'alertdialog') && pressEscape();
}
