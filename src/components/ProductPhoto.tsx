import { Package } from 'lucide-react';
import type { Category } from '@/hooks/db-hooks';
import { cldThumb } from '@/lib/cld';
import { cn } from '@/lib/utils';

interface Props {
  photo?: string | null;
  category?: Pick<Category, 'color' | 'icon'>;
  className?: string;
}

/** Foto produk. Produk tanpa foto memakai lambang dan warna kategorinya, sama seperti di self order. */
export default function ProductPhoto({ photo, category, className }: Props) {
  if (photo)
    return (
      <img
        src={cldThumb(photo)}
        alt=""
        loading="lazy"
        decoding="async"
        className={cn('bg-muted object-cover', className)}
      />
    );
  const color = category?.color || '#64748b';
  return (
    <span
      aria-hidden="true"
      className={cn('grid place-items-center text-3xl', className)}
      style={{
        background: `linear-gradient(140deg, color-mix(in srgb, ${color} 20%, transparent), color-mix(in srgb, ${color} 8%, transparent))`,
        color,
      }}
    >
      {category?.icon || <Package className="size-1/3" strokeWidth={1.5} />}
    </span>
  );
}
