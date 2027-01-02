import { Scissors } from 'lucide-react';
import { readableOn } from '@/domain/color';
import type { Voucher } from '@/hooks/db-hooks';
import { cldUrl } from '@/lib/cld';
import { cn } from '@/lib/utils';
import { useThemeHex } from '@/hooks/use-theme-color';
import { ownColor, period, terms, worth } from './voucher-text';

/** Tampilan voucher seperti tiket. Bentuknya sama dengan yang dilihat pelanggan di self order. */
export default function VoucherTicket({
  voucher: v,
  className,
}: {
  voucher: Voucher;
  className?: string;
}) {
  const theme = useThemeHex();
  const color = ownColor(v) || theme;
  const ink = readableOn(color);
  return (
    <div
      className={cn(
        'relative flex min-h-36 overflow-hidden rounded-2xl',
        className,
      )}
      style={{ background: color, color: ink }}
    >
      {v.photo && (
        <img
          src={
            v.photo.startsWith('data:')
              ? v.photo
              : cldUrl(v.photo, { w: 900, h: 400 })
          }
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {/* Lapisan warna menjaga tulisan tetap terbaca di atas foto apa pun. */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: v.photo
            ? `linear-gradient(95deg, ${color} 30%, ${color}d9 52%, ${color}26 100%)`
            : `radial-gradient(120% 130% at 100% 0%, ${ink}2e, transparent 60%)`,
        }}
      />
      <div className="relative flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-3xl font-extrabold leading-none tracking-tight">
            {worth(v)}
          </p>
          <p className="mt-2 line-clamp-2 max-w-[75%] text-[15px] font-semibold leading-snug">
            {v.title || 'Potongan belanja'}
          </p>
          {v.description && (
            <p className="mt-0.5 line-clamp-2 max-w-[75%] text-[13px] leading-snug opacity-90">
              {v.description}
            </p>
          )}
        </div>
        <p className="text-xs font-medium opacity-90">
          {[period(v), ...terms(v).slice(0, 2)].join(' · ')}
        </p>
      </div>
      <div
        className="relative flex w-[5.5rem] shrink-0 flex-col items-center justify-center gap-2 border-l-2 border-dashed px-2"
        style={{ borderColor: `${ink}73`, background: `${color}b3` }}
      >
        <Scissors
          aria-hidden="true"
          className="absolute -left-[9px] top-3 size-4 -rotate-90"
        />
        <span className="text-[11px] font-medium opacity-90">Kode</span>
        <span
          className={cn(
            'max-w-full break-all text-center font-mono font-bold leading-tight',
            // Kode panjang dikecilkan dulu sebelum terpaksa turun baris.
            (v.code?.length ?? 0) > 8 ? 'text-[11px]' : 'text-sm',
          )}
        >
          {v.code || 'KODE'}
        </span>
      </div>
      <span
        aria-hidden="true"
        className="absolute -top-2.5 right-[calc(5.5rem-10px)] size-5 rounded-full bg-card"
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-2.5 right-[calc(5.5rem-10px)] size-5 rounded-full bg-card"
      />
    </div>
  );
}
