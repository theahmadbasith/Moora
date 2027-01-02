import type { RefObject } from 'react';

/**
 * Bingkai bersama Dialog dan AlertDialog, terdiri dari dua lapis: bingkai yang diam dan isi yang bisa digulir.
 * Karena tombol tutup dan pegangan geser menempel di bingkai, keduanya tidak ikut tergulung.
 *
 * Di ponsel modal menjadi lembar bawah yang berhenti di bawah status bar. Di tablet dan komputer modal diletakkan
 * di tengah memakai margin, bukan translate: animasi masuk menulis ulang transform, sehingga modal yang
 * ditengahkan dengan translate sempat meloncat dari tempat lain.
 */
export const MODAL_FRAME = [
  'fixed z-50 flex flex-col overflow-hidden border bg-card text-card-foreground shadow-modal outline-none',
  'duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
  'max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:!max-w-none max-sm:max-h-[calc(100dvh-var(--sat)-0.75rem)] max-sm:rounded-t-3xl max-sm:border-x-0 max-sm:border-b-0',
  'max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom',
  'sm:inset-x-0 sm:top-[--sat] sm:bottom-[--sab] sm:m-auto sm:h-fit sm:w-[calc(100%-2rem)] max-w-lg sm:max-h-[calc(100dvh-var(--sat)-var(--sab)-2rem)] sm:rounded-2xl',
  'sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95',
].join(' ');

const BODY = 'grid min-h-0 flex-auto gap-4 overflow-y-auto overscroll-contain';
/** Jarak isi ke tepi modal. Di ponsel ditambah tinggi navbar perangkat. */
const PADDED = 'p-5 max-sm:pb-[calc(1.25rem+var(--sab))] max-sm:pt-3';
/** Modal yang mengatur jaraknya sendiri cukup diberi ruang navbar, tanpa sisa kosong di bawah tombolnya. */
const BARE = 'max-sm:pb-[--sab]';

/** Kelas ukuran dan bentuk milik bingkai. Sisanya (flex, gap, p-0) mengatur isi. */
const FRAME_CLASS =
  /^!?-?(?:(?:max-|min-)?[wh]-|rounded|bg-|border|shadow|outline|inset-|top-|bottom-|left-|right-|m-)/;

const baseOf = (name: string): string => {
  // Varian seperti `sm:` atau `data-[state=open]:` dibuang sampai titik dua terakhir di luar kurung siku.
  let depth = 0;
  let start = 0;
  for (let i = 0; i < name.length; i++) {
    if (name[i] === '[') depth++;
    else if (name[i] === ']') depth--;
    else if (name[i] === ':' && !depth) start = i + 1;
  }
  return name.slice(start);
};

/** Membagi kelas pemanggil ke bingkai dan isinya, supaya pemanggil tetap menulis satu className. */
export function splitClasses(className = ''): { frame: string; body: string } {
  const names = className.split(/\s+/).filter(Boolean);
  const own = (name: string) => FRAME_CLASS.test(baseOf(name));
  const bare = names.some((name) => baseOf(name) === 'p-0');
  return {
    frame: names.filter(own).join(' '),
    body: [
      BODY,
      bare ? BARE : PADDED,
      ...names.filter((name) => !own(name)),
    ].join(' '),
  };
}

export const OVERLAY =
  'fixed inset-0 z-50 bg-slate-950/55 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0';

export const CLOSE_BUTTON =
  'absolute right-3 top-3 z-50 grid size-9 place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:top-5';

/** Fokus jatuh ke modal, bukan ke isian pertama, supaya papan ketik ponsel tidak langsung muncul. */
export function focusFrame(event: Event, frame: RefObject<HTMLElement>) {
  event.preventDefault();
  frame.current?.focus({ preventScroll: true });
}
