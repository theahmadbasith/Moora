import type { PaymentMethod } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';

const BY_KIND: Record<string, string> = {
  tunai: 'tunai',
  qris: 'qris',
  transfer: 'transfer',
  'e-wallet': 'ewallet',
};

/** Lambang metode bayar. Yang lewat Midtrans memakai lambang jenisnya, karena mereknya dipilih pelanggan. */
export const paymentIcon = (method: PaymentMethod): string => {
  const online = method.category !== 'tunai' && method.provider === 'midtrans';
  return `/ico/${(!online && method.iconName) || BY_KIND[method.category] || 'lainnya'}.svg`;
};

/** Latarnya selalu putih karena banyak lambang bank tidak terbaca di atas warna gelap. */
export default function PaymentLogo({
  method,
  className,
}: {
  method: PaymentMethod;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'grid h-9 w-11 shrink-0 place-items-center rounded-lg border bg-white p-1',
        className,
      )}
    >
      <img
        src={paymentIcon(method)}
        alt=""
        className="size-full min-h-0 object-contain"
      />
    </span>
  );
}
