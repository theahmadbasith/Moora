import { useEffect, useRef } from 'react';

/** Scanner mengetik jauh lebih cepat dari manusia, lalu menekan Enter atau Tab. */
const MAX_GAP_MS = 45;
const MIN_LENGTH = 4;

type Field = HTMLInputElement | HTMLTextAreaElement;
const isField = (el: EventTarget | null): el is Field =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

/** Hasil scan yang sempat masuk ke kotak isian dikeluarkan lagi. */
function strip(field: Field, code: string) {
  if (!field.value.endsWith(code)) return;
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(
    field,
    field.value.slice(0, -code.length),
  );
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Menangkap scanner USB atau Bluetooth yang bekerja sebagai keyboard, di mana pun
 * kursor berada. Tidak aktif saat dialog terbuka supaya isian di sana tidak terganggu.
 */
export function useScanner(onScan: (code: string) => void, enabled = true) {
  const latest = useRef(onScan);
  latest.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    let code = '';
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const now = e.timeStamp || performance.now();
      const fast = now - last <= MAX_GAP_MS;
      last = now;
      if (e.key === 'Enter' || e.key === 'Tab') {
        const scanned = code;
        code = '';
        if (!fast || scanned.length < MIN_LENGTH) return;
        if (
          document.querySelector(
            '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]',
          )
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (isField(e.target)) strip(e.target, scanned);
        latest.current(scanned);
        return;
      }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) {
        if (e.key !== 'Shift') code = '';
        return;
      }
      code = fast ? code + e.key : e.key;
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}
