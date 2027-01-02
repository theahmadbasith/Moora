import { createLucideIcon } from 'lucide-react';

/** Ikon uang bertulisan Rp, pengganti ikon bawaan yang bergambar dolar. */
export const ReceiptRp = createLucideIcon('ReceiptRp', [
  ['path', { d: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2Z', key: 'kertas' }],
  ['path', { d: 'M7 7h10', key: 'garis' }],
  ['path', { d: 'M7.5 16V11h2a1.5 1.5 0 0 1 0 3H7.5', key: 'r' }],
  ['path', { d: 'M9.5 14l1.5 2', key: 'kaki' }],
  ['path', { d: 'M13.5 18V13h2a1.5 1.5 0 0 1 0 3H13.5', key: 'p' }],
]);

export const CircleRp = createLucideIcon('CircleRp', [
  ['circle', { cx: '12', cy: '12', r: '10', key: 'koin' }],
  ['path', { d: 'M7.5 15V8h2a2 2 0 0 1 0 4h-2', key: 'r' }],
  ['path', { d: 'm9.5 12 2 3', key: 'kaki' }],
  ['path', { d: 'M14 17.5v-6h1a1.75 1.75 0 0 1 0 3.5h-1', key: 'p' }],
]);
