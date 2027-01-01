import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import type {
  ProductVariantGroup,
  ProductVariantOption,
} from '@/hooks/db-hooks';
import { digits } from '@/lib/money';

const swap = <T,>(list: T[], at: number, next: T): T[] =>
  list.map((item, index) => (index === at ? next : item));
const KINDS = [
  { value: 'single', label: 'Pilih satu' },
  { value: 'multiple', label: 'Boleh beberapa' },
] as const;
const PRESETS: { label: string; group: ProductVariantGroup }[] = [
  {
    label: 'Ukuran',
    group: {
      name: 'Ukuran',
      type: 'single',
      required: true,
      options: [
        { name: 'Reguler', price: 0 },
        { name: 'Besar', price: 0 },
      ],
    },
  },
  {
    label: 'Suhu',
    group: {
      name: 'Suhu',
      type: 'single',
      required: true,
      options: [
        { name: 'Panas', price: 0 },
        { name: 'Dingin', price: 0 },
      ],
    },
  },
  {
    label: 'Gula',
    group: {
      name: 'Gula',
      type: 'single',
      required: false,
      options: [
        { name: 'Normal', price: 0 },
        { name: 'Sedikit', price: 0 },
        { name: 'Tanpa gula', price: 0 },
      ],
    },
  },
  {
    label: 'Topping',
    group: {
      name: 'Topping',
      type: 'multiple',
      required: false,
      options: [{ name: '', price: 0 }],
    },
  },
];

interface Props {
  variants: ProductVariantGroup[];
  onChange: (variants: ProductVariantGroup[]) => void;
}

export default function ProductVariantEditor({ variants, onChange }: Props) {
  const group = (at: number, part: Partial<ProductVariantGroup>) =>
    onChange(swap(variants, at, { ...variants[at], ...part }));
  const option = (
    at: number,
    index: number,
    part: Partial<ProductVariantOption>,
  ) => {
    const options = variants[at].options;
    group(at, {
      options: swap(options, index, { ...options[index], ...part }),
    });
  };
  const unused = PRESETS.filter(
    (preset) =>
      !variants.some(
        (variant) =>
          variant.name.trim().toLowerCase() === preset.label.toLowerCase(),
      ),
  );

  return (
    <section aria-label="Varian" className="space-y-3">
      <div>
        <h3 className="text-sm font-medium">Varian</h3>
        <p className="text-sm text-muted-foreground">
          Misalnya ukuran, tingkat gula, atau tambahan topping.
        </p>
      </div>
      {variants.map((variant, at) => {
        const title = variant.name || String(at + 1);
        return (
          <div
            key={at}
            className="space-y-3 rounded-2xl border bg-muted/30 p-3"
          >
            <div className="flex gap-2">
              <Input
                aria-label={`Nama varian ${at + 1}`}
                placeholder="Nama, misalnya Ukuran"
                className="h-11 rounded-xl bg-card text-base font-medium"
                value={variant.name}
                onChange={(event) => group(at, { name: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 text-destructive hover:text-destructive"
                aria-label={`Hapus varian ${title}`}
                onClick={() =>
                  onChange(variants.filter((_, index) => index !== at))
                }
              >
                <Trash2 />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Segmented
                label={`Cara memilih ${title}`}
                value={variant.type}
                options={KINDS}
                onChange={(type) => group(at, { type })}
                className="shadow-none"
              />
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={variant.required}
                  onCheckedChange={(on) => group(at, { required: on === true })}
                />
                Wajib dipilih
              </label>
            </div>
            <ul className="space-y-2">
              {variant.options.map((item, index) => (
                <li key={index} className="flex gap-2">
                  <Input
                    aria-label={`Pilihan ${index + 1} ${variant.name}`}
                    placeholder="Pilihan"
                    className="h-11 min-w-0 flex-1 rounded-xl bg-card text-base"
                    value={item.name}
                    onChange={(event) =>
                      option(at, index, { name: event.target.value })
                    }
                  />
                  <Input
                    aria-label={`Tambahan harga ${item.name || index + 1}`}
                    inputMode="numeric"
                    placeholder="+ Rp 0"
                    className="h-11 w-28 shrink-0 rounded-xl bg-card text-base tabular-nums sm:w-36"
                    value={
                      item.price
                        ? `+ Rp ${item.price.toLocaleString('id-ID')}`
                        : ''
                    }
                    onChange={(event) =>
                      option(at, index, { price: digits(event.target.value) })
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label={`Hapus pilihan ${item.name || index + 1}`}
                    onClick={() =>
                      group(at, {
                        options: variant.options.filter(
                          (_, other) => other !== index,
                        ),
                      })
                    }
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="ghost"
              className="h-11 text-primary hover:text-primary"
              onClick={() =>
                group(at, {
                  options: [...variant.options, { name: '', price: 0 }],
                })
              }
            >
              <Plus />
              Tambah pilihan
            </Button>
          </div>
        );
      })}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {unused.map((preset) => (
          <Button
            key={preset.label}
            type="button"
            variant="outline"
            className="h-11 rounded-full border-dashed"
            onClick={() =>
              onChange([...variants, structuredClone(preset.group)])
            }
          >
            <Plus />
            {preset.label}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full border-dashed max-sm:[&:nth-child(odd)]:col-span-2"
          onClick={() =>
            onChange([
              ...variants,
              {
                name: '',
                type: 'single',
                required: false,
                options: [{ name: '', price: 0 }],
              },
            ])
          }
        >
          <Plus />
          Tambah varian
        </Button>
      </div>
    </section>
  );
}
