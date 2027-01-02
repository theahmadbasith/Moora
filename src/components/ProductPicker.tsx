import { useMemo, useState } from 'react';
import { CheckRow } from '@/components/ui/check-row';
import { SearchField } from '@/components/ui/search-field';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

interface Choice {
  id?: string | number;
  name: string;
  price?: number;
}

/** Daftar centang dengan pencarian, untuk memilih banyak produk atau kategori. */
export default function ProductPicker({
  choices,
  value,
  onChange,
  label,
  className,
}: {
  choices: Choice[];
  value: string[];
  onChange: (ids: string[]) => void;
  label: string;
  className?: string;
}) {
  const [search, setSearch] = useState('');
  const list = useMemo(() => {
    const word = search.trim().toLowerCase();
    return choices
      .filter((c) => !word || c.name.toLowerCase().includes(word))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [choices, search]);
  return (
    <div className={cn('overflow-hidden rounded-xl border', className)}>
      {choices.length > 8 && (
        <div className="border-b p-2">
          <SearchField
            label={label}
            placeholder={label}
            value={search}
            onChange={setSearch}
          />
        </div>
      )}
      <div
        role="group"
        aria-label="Pilihan"
        className="max-h-64 divide-y overflow-y-auto overscroll-contain"
      >
        {list.map((choice) => {
          const id = String(choice.id);
          return (
            <CheckRow
              key={id}
              checked={value.includes(id)}
              onChange={(on) =>
                onChange(
                  on ? [...value, id] : value.filter((other) => other !== id),
                )
              }
              end={
                choice.price !== undefined && (
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {rp(choice.price)}
                  </span>
                )
              }
            >
              {choice.name}
            </CheckRow>
          );
        })}
        {!list.length && (
          <p className="p-4 text-center text-sm text-muted-foreground">
            Tidak ditemukan.
          </p>
        )}
      </div>
      <p className="border-t bg-muted/50 px-3 py-2 text-sm font-medium">
        {value.length} dipilih
      </p>
    </div>
  );
}
