import type { Tone } from '@/components/ui/surface';
import { rp } from '@/lib/money';

export const when = (iso?: string): string =>
  iso
    ? new Date(iso).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';

/** Selisih uang laci: lebih berarti uangnya lebih banyak daripada catatan. */
export const gapText = (gap: number): string =>
  gap === 0 ? 'Uang pas' : gap > 0 ? `Lebih ${rp(gap)}` : `Kurang ${rp(-gap)}`;
export const gapTone = (gap: number): Tone =>
  gap === 0 ? 'hijau' : gap > 0 ? 'kuning' : 'merah';
