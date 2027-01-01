import type { RefObject } from 'react';

/**
 * Bingkai bersama Dialog dan AlertDialog. Di ponsel modal menjadi lembar bawah yang berhenti di bawah status bar
 * dan di atas navbar perangkat. Di tablet dan komputer modal berada di tengah.
 */
export const MODAL_FRAME = [
  'fixed z-50 grid gap-4 overflow-y-auto overscroll-contain border bg-card text-card-foreground shadow-modal outline-none',
  'duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
  'max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:!max-w-none max-sm:max-h-[calc(100dvh-var(--sat)-0.75rem)] max-sm:rounded-t-3xl max-sm:border-x-0 max-sm:border-b-0',
  'max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom',
  'sm:left-1/2 sm:top-[calc(50%+(var(--sat)-var(--sab))/2)] sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-h-[calc(100dvh-var(--sat)-var(--sab)-2rem)] sm:rounded-2xl',
  'sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95',
].join(' ');

/** Jarak isi ke tepi modal. Di ponsel ditambah tinggi navbar perangkat. */
export const MODAL_PADDING = 'p-5 max-sm:pb-[calc(1.25rem+var(--sab))] sm:p-6';

export const OVERLAY = 'fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0';

/** Fokus jatuh ke modal, bukan ke isian pertama, supaya papan ketik ponsel tidak langsung muncul. */
export function focusFrame(event: Event, frame: RefObject<HTMLElement>) {
  event.preventDefault();
  frame.current?.focus({ preventScroll: true });
}
