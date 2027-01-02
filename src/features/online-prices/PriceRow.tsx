import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import ProductPhoto from '@/components/ProductPhoto';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  channelEarning,
  extraPrice,
  menuPrice,
  type ChannelItem,
  type PriceList,
} from '@/domain/channels';
import type { Category, Product } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const text = (value?: number | null) =>
  value ? value.toLocaleString('id-ID') : '';

/** Satu menu: harga di aplikasi, perkiraan uang yang diterima, dan harga tambahan variannya. */
export default function PriceRow({
  product,
  category,
  item,
  prices,
  commission,
  disabled,
  onChange,
}: {
  product: Product;
  category?: Category;
  item?: ChannelItem;
  prices: PriceList;
  commission: number;
  disabled: boolean;
  onChange: (change: Partial<ChannelItem>) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = !item?.off;
  const { received, profit } = channelEarning(
    menuPrice(product, prices),
    commission,
    Number(product.hpp),
  );
  const auto = menuPrice(product, { ...prices, items: new Map() });
  const groups = (product.variants ?? []).filter((group) =>
    group.options.some((option) => option.price > 0),
  );
  const setExtra = (group: string, option: string, price: number | null) =>
    onChange({
      extras: [
        ...(item?.extras ?? []).filter(
          (row) => row.group !== group || row.option !== option,
        ),
        ...(price === null ? [] : [{ group, option, price }]),
      ],
    });

  return (
    <li className="p-3.5 sm:px-5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 md:grid-cols-[auto_minmax(0,1fr)_10rem_11rem_auto]">
        <ProductPhoto
          photo={product.photo}
          category={category}
          className={cn(
            'size-12 shrink-0 rounded-xl text-xl',
            !active && 'opacity-50 grayscale',
          )}
        />
        <div className="min-w-0">
          <p
            className={cn(
              'truncate font-semibold leading-snug',
              !active && 'text-muted-foreground',
            )}
          >
            {product.name}
          </p>
          <p className="text-[13px] text-muted-foreground">
            Di outlet {rp(product.price)}
          </p>
        </div>
        <Switch
          className="md:order-last"
          aria-label={`Jual ${product.name}`}
          checked={active}
          disabled={disabled}
          onCheckedChange={(on) => onChange({ off: !on })}
        />
        {active && (
          <>
            <label className="relative col-span-2 md:col-span-1">
              <span className="sr-only">Harga {product.name}</span>
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                Rp
              </span>
              <Input
                inputMode="numeric"
                autoComplete="off"
                className="h-12 pl-9 text-base font-semibold tabular-nums"
                disabled={disabled}
                placeholder={text(auto)}
                value={text(item?.price)}
                onChange={(event) =>
                  onChange({ price: digits(event.target.value) || null })
                }
              />
            </label>
            <p className="text-right text-[13px] leading-snug text-muted-foreground max-md:min-w-24">
              Diterima <b className="tabular-nums">{rp(received)}</b>
              <span
                className={cn(
                  'block font-medium tabular-nums',
                  profit < 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-emerald-700 dark:text-emerald-300',
                )}
              >
                {profit < 0 ? 'Rugi' : 'Untung'} {rp(Math.abs(profit))}
              </span>
            </p>
          </>
        )}
      </div>
      {active && groups.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="mt-1 flex h-11 items-center gap-1.5 text-sm font-medium text-primary"
          >
            Harga varian
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>
          {open && (
            <div className="grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {groups.flatMap((group) =>
                group.options
                  .filter((option) => option.price > 0)
                  .map((option) => {
                    const own = item?.extras?.find(
                      (row) =>
                        row.group === group.name && row.option === option.name,
                    );
                    return (
                      <label
                        key={`${group.name}|${option.name}`}
                        className="flex items-center gap-3 text-sm"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {option.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {group.name}, {rp(option.price)}
                          </span>
                        </span>
                        <Input
                          aria-label={`Harga ${group.name} ${option.name} ${product.name}`}
                          inputMode="numeric"
                          autoComplete="off"
                          disabled={disabled}
                          className="h-11 w-28 bg-card text-right tabular-nums"
                          placeholder={text(
                            extraPrice(
                              undefined,
                              {
                                groupName: group.name,
                                optionName: option.name,
                                price: option.price,
                              },
                              prices,
                            ),
                          )}
                          value={own ? own.price.toLocaleString('id-ID') : ''}
                          onChange={(event) =>
                            setExtra(
                              group.name,
                              option.name,
                              event.target.value.trim()
                                ? digits(event.target.value)
                                : null,
                            )
                          }
                        />
                      </label>
                    );
                  }),
              )}
            </div>
          )}
        </>
      )}
    </li>
  );
}
