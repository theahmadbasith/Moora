import type { QrCardStyle } from '@/hooks/db-hooks';

export const DEFAULT_STYLE: QrCardStyle = {
  color: '#0f172a',
  layout: 'bersih',
  heading: '',
  note: 'Pindai untuk melihat menu dan memesan',
  wifi: '',
};

export const LAYOUTS: { value: QrCardStyle['layout']; label: string }[] = [
  { value: 'bersih', label: 'Bersih' },
  { value: 'blok', label: 'Blok warna' },
  { value: 'bingkai', label: 'Bingkai' },
];

/** Gaya tersimpan bisa berasal dari versi lama atau diubah di luar aplikasi, jadi tiap nilainya diperiksa. */
export function readStyle(saved?: Partial<QrCardStyle> | null): QrCardStyle {
  const text = (value: unknown, fallback: string, max: number): string =>
    typeof value === 'string' ? value.slice(0, max) : fallback;
  return {
    color: /^#[0-9a-f]{6}$/i.test(saved?.color ?? '')
      ? saved!.color!
      : DEFAULT_STYLE.color,
    layout: LAYOUTS.some((item) => item.value === saved?.layout)
      ? saved!.layout!
      : DEFAULT_STYLE.layout,
    heading: text(saved?.heading, DEFAULT_STYLE.heading, 40),
    note: text(saved?.note, DEFAULT_STYLE.note, 80),
    wifi: text(saved?.wifi, DEFAULT_STYLE.wifi, 60),
  };
}
