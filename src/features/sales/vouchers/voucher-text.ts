import {
  voucherExpired,
  voucherFrom,
  voucherUntil,
  voucherWaiting,
} from '@/domain/cart';
import type { Tone } from '@/components/ui/surface';
import type { Voucher } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';

/** Warna bawaan versi lama. Voucher dengan warna ini dianggap belum memilih warna sendiri. */
const OLD_DEFAULT = '#0b6fd8';

/** Warna pilihan sendiri, atau kosong bila mengikuti tema toko. */
export const ownColor = (v: Pick<Voucher, 'color'> | null): string =>
  v?.color && v.color.toLowerCase() !== OLD_DEFAULT ? v.color : '';

export const worth = (v: Pick<Voucher, 'type' | 'value'>): string =>
  v.type === 'percentage' ? `${v.value}%` : rp(v.value);

export function voucherState(v: Voucher): { label: string; tone: Tone } {
  if (!v.isActive) return { label: 'Dimatikan', tone: 'netral' };
  if (voucherExpired(v)) return { label: 'Berakhir', tone: 'merah' };
  if (voucherWaiting(v)) return { label: 'Terjadwal', tone: 'kuning' };
  return { label: 'Berlaku', tone: 'hijau' };
}

const day = (d: Date) =>
  d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });

export function period(v: Voucher): string {
  const [from, until] = [voucherFrom(v), voucherUntil(v)];
  if (from && until) return `${day(from)} - ${day(until)}`;
  if (until) return `Sampai ${day(until)}`;
  return from ? `Mulai ${day(from)}` : 'Tanpa batas waktu';
}

/** Syarat yang perlu diketahui pelanggan, satu baris satu syarat. */
export function terms(v: Voucher): string[] {
  return [
    v.minSpend ? `Belanja minimal ${rp(v.minSpend)}` : '',
    v.type === 'percentage' && v.maxDiscount
      ? `Potongan paling banyak ${rp(v.maxDiscount)}`
      : '',
    v.applicableProductIds?.length
      ? `${v.applicableProductIds.length} menu tertentu`
      : 'Semua menu',
  ].filter(Boolean);
}
