import { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SwitchRow } from '@/components/ui/field';
import { SelectBox } from '@/components/ui/select-box';
import {
  costShare,
  priceFor,
  recipeCost,
  type Ingredient,
  type Portion,
  type Recipe,
  type VariantPortions,
} from '@/domain/ingredient';
import { dbDelete, dbInsert, dbUpdate, type Product } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import DecimalInput from './DecimalInput';

const BLANK: Portion = { ingredientId: '', quantity: 0 };
/** Biaya bahan yang dituju saat menyarankan harga. */
const TARGET = 0.3;
const filled = (rows: Portion[]): Portion[] =>
  rows.filter((row) => row.ingredientId && row.quantity > 0);

interface Props {
  product: Product;
  recipe?: Recipe;
  ingredients: Ingredient[];
  /** Menu lain yang sudah punya resep, sebagai sumber salinan. */
  others: Product[];
  recipes: Recipe[];
  edit: boolean;
  onClose: () => void;
}

export default function RecipeEditor({
  product,
  recipe,
  ingredients,
  others,
  recipes,
  edit,
  onClose,
}: Props) {
  const [items, setItems] = useState<Portion[]>(
    recipe?.items.length ? recipe.items : [BLANK],
  );
  const [variants, setVariants] = useState<VariantPortions[]>(
    recipe?.variants ?? [],
  );
  const [setsCost, setSetsCost] = useState(true);
  const [saving, setSaving] = useState(false);

  const options = (product.variants ?? []).flatMap((group) =>
    group.options.map((option) => ({
      groupName: group.name,
      optionName: option.name,
      price: option.price,
    })),
  );
  const extraOf = (option: { groupName: string; optionName: string }) =>
    variants.find(
      (entry) =>
        entry.groupName === option.groupName &&
        entry.optionName === option.optionName,
    )?.items ?? [];
  const setExtra = (
    { groupName, optionName }: { groupName: string; optionName: string },
    rows: Portion[],
  ) =>
    setVariants([
      ...variants.filter(
        (entry) =>
          entry.groupName !== groupName || entry.optionName !== optionName,
      ),
      ...(rows.length ? [{ groupName, optionName, items: rows }] : []),
    ]);

  const { cost, missing } = recipeCost(filled(items), ingredients);
  const share = costShare(cost, product.price);
  const copy = (id: string) => {
    const source = recipes.find((entry) => entry.id === id);
    if (source) setItems(source.items);
  };

  const save = async () => {
    const rows = filled(items);
    if (!rows.length && !recipe) {
      toast.error('Pilih bahan dan isi takarannya.');
      return;
    }
    setSaving(true);
    try {
      if (!rows.length) await dbDelete('recipes', product.id!);
      else
        await dbInsert('recipes', {
          id: String(product.id),
          items: rows,
          // Pilihan yang sudah dihapus dari menu tidak ikut disimpan.
          variants: options
            .map(({ groupName, optionName }) => ({
              groupName,
              optionName,
              items: filled(extraOf({ groupName, optionName })),
            }))
            .filter((entry) => entry.items.length),
          updatedAt: new Date().toISOString(),
        });
      if (rows.length && setsCost && !missing && cost !== product.hpp) {
        await dbUpdate('products', product.id!, { hpp: cost });
        await dbInsert('hppHistory', {
          productId: String(product.id),
          oldHpp: Number(product.hpp) || 0,
          newHpp: cost,
          source: 'recipe',
          date: new Date().toISOString(),
        });
      }
      toast.success(rows.length ? 'Resep disimpan.' : 'Resep dihapus.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message || 'Resep gagal disimpan.');
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b p-5 text-left">
          <DialogTitle>{product.name}</DialogTitle>
          <DialogDescription>Bahan untuk satu porsi</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          <section aria-label="Bahan dasar" className="space-y-3">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h3 className="font-semibold">Bahan dasar</h3>
              {edit && others.length > 0 && (
                <SelectBox
                  label="Salin dari menu lain"
                  placeholder="Salin dari menu lain"
                  className="w-52"
                  value=""
                  onChange={copy}
                  options={others.map((entry) => ({
                    value: String(entry.id),
                    label: entry.name,
                    icon: <Copy className="size-4" />,
                  }))}
                />
              )}
            </div>
            <PortionRows
              id="dasar"
              rows={items}
              ingredients={ingredients}
              edit={edit}
              onChange={setItems}
            />
          </section>
          {options.length > 0 && (
            <section aria-label="Tambahan per pilihan" className="space-y-3">
              <div>
                <h3 className="font-semibold">Tambahan per pilihan</h3>
                <p className="text-sm text-muted-foreground">
                  Isi bila pilihannya memakai bahan lebih banyak.
                </p>
              </div>
              {options.map((option) => {
                const key = `${option.groupName}-${option.optionName}`;
                const rows = extraOf(option);
                const extra = recipeCost(filled(rows), ingredients).cost;
                return (
                  <div key={key} className="rounded-xl border p-3.5">
                    <div className="mb-2.5 flex items-baseline justify-between gap-3">
                      <p className="min-w-0 font-medium">
                        {option.optionName}
                        <span className="ml-2 text-sm font-normal text-muted-foreground">
                          {option.groupName}
                        </span>
                      </p>
                      {extra > 0 && (
                        <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
                          Biaya {rp(extra)}, harga +{rp(option.price)}
                        </p>
                      )}
                    </div>
                    <PortionRows
                      id={key}
                      rows={rows}
                      ingredients={ingredients}
                      edit={edit}
                      onChange={(next) => setExtra(option, next)}
                    />
                  </div>
                );
              })}
            </section>
          )}
        </div>
        <div className="shrink-0 space-y-3 border-t p-5 max-sm:pb-[calc(1.25rem+var(--sab))]">
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <Figure label="Biaya bahan" value={rp(cost)} />
            <Figure
              label="Dari harga jual"
              value={share === null ? '–' : `${Math.round(share * 100)}%`}
            />
            <Figure
              label={`Harga saran ${TARGET * 100}%`}
              value={cost ? rp(priceFor(cost, TARGET)) : '–'}
            />
          </dl>
          {edit && (
            <>
              <SwitchRow
                label="Pakai sebagai HPP"
                note={
                  missing
                    ? 'Ada bahan yang sudah dihapus, jadi biayanya belum lengkap.'
                    : `HPP sekarang ${rp(product.hpp)}`
                }
                checked={setsCost && !missing}
                disabled={missing}
                onChange={setSetsCost}
              />
              <Button
                className="h-12 w-full"
                disabled={saving}
                onClick={() => void save()}
              >
                Simpan resep
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const Figure = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="truncate text-muted-foreground">{label}</dt>
    <dd className="text-base font-bold tabular-nums">{value}</dd>
  </div>
);

/** Baris bahan dengan takarannya. Satu bahan hanya bisa dipilih sekali. */
function PortionRows({
  id,
  rows,
  ingredients,
  edit,
  onChange,
}: {
  id: string;
  rows: Portion[];
  ingredients: Ingredient[];
  edit: boolean;
  onChange: (rows: Portion[]) => void;
}) {
  const taken = new Set(rows.map((row) => row.ingredientId));
  const change = (index: number, part: Partial<Portion>) =>
    onChange(rows.map((row, at) => (at === index ? { ...row, ...part } : row)));
  return (
    <div className="space-y-2">
      {rows.map((row, index) => {
        const ingredient = ingredients.find(
          (entry) => entry.id === row.ingredientId,
        );
        return (
          <div
            key={row.ingredientId || `baru-${index}`}
            className="flex items-center gap-2"
          >
            <SelectBox
              label="Bahan"
              placeholder={row.ingredientId ? 'Bahan dihapus' : 'Pilih bahan'}
              className="min-w-0 flex-1"
              disabled={!edit}
              value={row.ingredientId}
              onChange={(ingredientId) => change(index, { ingredientId })}
              options={ingredients
                .filter(
                  (entry) =>
                    entry.id === row.ingredientId || !taken.has(entry.id),
                )
                .map((entry) => ({ value: entry.id, label: entry.name }))}
            />
            {edit ? (
              <DecimalInput
                id={`takaran-${id}-${index}`}
                label={`Takaran ${ingredient?.name ?? 'bahan'}`}
                className="w-32 shrink-0"
                value={row.quantity}
                suffix={ingredient?.unit}
                onChange={(quantity) => change(index, { quantity })}
              />
            ) : (
              <span className="w-24 shrink-0 text-right tabular-nums">
                {row.quantity.toLocaleString('id-ID')} {ingredient?.unit}
              </span>
            )}
            {edit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 text-destructive hover:text-destructive"
                aria-label={`Hapus ${ingredient?.name ?? 'baris'}`}
                onClick={() => onChange(rows.filter((_, at) => at !== index))}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        );
      })}
      {edit && taken.size < ingredients.length && !taken.has('') && (
        <Button
          variant="ghost"
          className="h-11 text-primary"
          onClick={() => onChange([...rows, BLANK])}
        >
          <Plus />
          Bahan
        </Button>
      )}
    </div>
  );
}
