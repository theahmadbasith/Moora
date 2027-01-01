import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ChoiceTiles } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import {
  ingredientProblem,
  unitCost,
  UNITS,
  type Ingredient,
} from '@/domain/ingredient';
import {
  dbInsert,
  dbUpdate,
  useDbQuery,
  type Supplier,
} from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import DecimalInput from './DecimalInput';

const UNIT_LABEL = { gram: 'Gram', ml: 'Mililiter', pcs: 'Buah (pcs)' };

export const BLANK_INGREDIENT: Omit<Ingredient, 'id'> = {
  name: '',
  unit: 'gram',
  packName: 'bungkus',
  packSize: 1000,
  packPrice: 0,
  minStock: 0,
  supplierId: null,
};

export default function IngredientForm({
  ingredient,
  others,
  onClose,
}: {
  ingredient: Ingredient | null;
  others: Ingredient[];
  onClose: () => void;
}) {
  const suppliers = useDbQuery<Supplier>('suppliers');
  const [form, setForm] = useState<Omit<Ingredient, 'id'>>(() => {
    if (!ingredient) return BLANK_INGREDIENT;
    const { id: _id, ...rest } = ingredient;
    return rest;
  });
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<typeof form>) => setForm({ ...form, ...part });
  const pack = form.packName.trim() || 'kemasan';

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = ingredientProblem(
      form,
      others.filter((entry) => entry.id !== ingredient?.id),
    );
    if (problem) {
      toast.error(problem);
      return;
    }
    const data = { ...form, name: form.name.trim(), packName: pack };
    setSaving(true);
    try {
      await (ingredient
        ? dbUpdate('ingredients', ingredient.id, data)
        : dbInsert('ingredients', data));
      toast.success('Bahan disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message || 'Bahan gagal disimpan.');
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>
            {ingredient ? 'Ubah bahan' : 'Tambah bahan'}
          </DialogTitle>
          <DialogDescription>
            Dipakai di resep semua outlet. Sisanya dihitung per outlet.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void save(event)} className="space-y-4">
          <Field label="Nama bahan" htmlFor="bahan-nama">
            <Input
              id="bahan-nama"
              required
              maxLength={60}
              className="h-12"
              placeholder="Susu segar"
              value={form.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
          <Field label="Satuan di resep">
            <ChoiceTiles
              label="Satuan di resep"
              columns={3}
              value={form.unit}
              onChange={(unit) => set({ unit })}
              options={UNITS.map((unit) => ({
                value: unit,
                label: UNIT_LABEL[unit],
              }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kemasan beli" htmlFor="bahan-kemasan">
              <Input
                id="bahan-kemasan"
                maxLength={20}
                className="h-12"
                placeholder="karton"
                value={form.packName}
                onChange={(event) => set({ packName: event.target.value })}
              />
            </Field>
            <Field label={`Isi per ${pack}`} htmlFor="bahan-isi">
              <DecimalInput
                id="bahan-isi"
                value={form.packSize}
                suffix={form.unit}
                onChange={(packSize) => set({ packSize })}
              />
            </Field>
          </div>
          <Field
            label={`Harga per ${pack}`}
            htmlFor="bahan-harga"
            note={
              form.packPrice > 0 && form.packSize > 0
                ? `${unitCost(form).toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 1 })} per ${form.unit}`
                : undefined
            }
          >
            <Input
              id="bahan-harga"
              inputMode="numeric"
              autoComplete="off"
              className="h-12 tabular-nums"
              placeholder="Rp 0"
              value={form.packPrice ? rp(form.packPrice) : ''}
              onChange={(event) =>
                set({ packPrice: digits(event.target.value) })
              }
            />
          </Field>
          <Field
            label="Ingatkan saat sisa"
            htmlFor="bahan-batas"
            note="Kosongkan bila tidak perlu diingatkan sebelum habis."
          >
            <DecimalInput
              id="bahan-batas"
              value={form.minStock}
              suffix={form.unit}
              onChange={(minStock) => set({ minStock })}
            />
          </Field>
          {suppliers.length > 0 && (
            <Field label="Supplier" htmlFor="bahan-supplier">
              <SelectBox
                id="bahan-supplier"
                label="Supplier"
                value={String(form.supplierId ?? '')}
                onChange={(id) => set({ supplierId: id || null })}
                options={optionsOf(suppliers, 'Tanpa supplier')}
              />
            </Field>
          )}
          <Button type="submit" className="h-12 w-full" disabled={saving}>
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
