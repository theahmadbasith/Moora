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
import { Segmented } from '@/components/ui/segmented';
import { Stepper } from '@/components/ui/stepper';
import {
  amountText,
  unitCost,
  type IngredientStock,
  type MoveKind,
} from '@/domain/ingredient';
import { dbInsert, dbUpdate } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import DecimalInput from './DecimalInput';

const ACTIONS: { value: MoveKind; label: string }[] = [
  { value: 'masuk', label: 'Masuk' },
  { value: 'hitung', label: 'Hitung' },
  { value: 'buang', label: 'Terbuang' },
];
const NOTE: Record<MoveKind, string> = {
  masuk: 'Bahan yang baru dibeli atau diterima.',
  hitung: 'Jumlah yang benar-benar ada sekarang. Menjadi awal hitungan baru.',
  buang: 'Basi, tumpah, atau rusak.',
};
const DONE: Record<MoveKind, string> = {
  masuk: 'Bahan masuk dicatat.',
  hitung: 'Hitungan disimpan.',
  buang: 'Bahan terbuang dicatat.',
};

/** Mencatat satu bahan: masuk, hitungan fisik, atau terbuang. */
export default function MoveDialog({
  row,
  outlet,
  first,
  exact,
  onClose,
}: {
  row: IngredientStock;
  outlet: { id: string; name: string };
  first: MoveKind;
  /** Perkiraan sistem bisa dipercaya, jadi selisihnya boleh ditampilkan dan disimpan. */
  exact: boolean;
  onClose: () => void;
}) {
  const { ingredient, left } = row;
  const { authData } = usePermissions();
  const [kind, setKind] = useState<MoveKind>(first);
  const [packs, setPacks] = useState(first === 'masuk' ? 1 : 0);
  const [loose, setLoose] = useState(0);
  const [price, setPrice] = useState(ingredient.packPrice);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const quantity = packs * ingredient.packSize + loose;
  const gap =
    kind === 'hitung' && exact && left !== null ? quantity - left : null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (kind !== 'hitung' && quantity <= 0) {
      toast.error('Jumlahnya belum diisi.');
      return;
    }
    setSaving(true);
    try {
      await dbInsert('ingredientMoves', {
        ingredientId: ingredient.id,
        outletId: outlet.id,
        kind,
        quantity,
        expected: kind === 'hitung' && exact ? left : null,
        cost:
          kind === 'masuk'
            ? Math.round((price / ingredient.packSize) * quantity)
            : Math.round(unitCost(ingredient) * quantity),
        note: note.trim(),
        by: authData.name || authData.username || '',
        date: new Date().toISOString(),
      });
      // Harga beli terbaru langsung dipakai untuk menghitung biaya resep.
      if (kind === 'masuk' && price > 0 && price !== ingredient.packPrice)
        await dbUpdate('ingredients', ingredient.id, { packPrice: price });
      toast.success(DONE[kind]);
      onClose();
    } catch (error) {
      toast.error((error as Error).message || 'Catatan gagal disimpan.');
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>{ingredient.name}</DialogTitle>
          <DialogDescription>{outlet.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void save(event)} className="space-y-4">
          <div>
            <Segmented
              fill
              label="Jenis catatan"
              value={kind}
              onChange={setKind}
              options={ACTIONS}
            />
            <p className="mt-2 text-sm text-muted-foreground">{NOTE[kind]}</p>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <div className="min-w-0">
              <p className="font-medium first-letter:uppercase">
                {ingredient.packName}
              </p>
              <p className="text-sm text-muted-foreground">
                Isi {amountText(ingredient.packSize, ingredient.unit)}
              </p>
            </div>
            <Stepper
              name={ingredient.packName}
              min={0}
              value={packs}
              onChange={setPacks}
            />
          </div>
          <Field
            label={kind === 'masuk' ? 'Tambahan eceran' : 'Yang tidak utuh'}
            htmlFor="bahan-eceran"
          >
            <DecimalInput
              id="bahan-eceran"
              value={loose}
              suffix={ingredient.unit}
              onChange={setLoose}
            />
          </Field>
          {kind === 'masuk' && (
            <Field
              label={`Harga per ${ingredient.packName}`}
              htmlFor="bahan-harga-beli"
              note={
                price !== ingredient.packPrice && price > 0
                  ? `Sebelumnya ${rp(ingredient.packPrice)}. Biaya resep ikut berubah.`
                  : undefined
              }
            >
              <Input
                id="bahan-harga-beli"
                inputMode="numeric"
                autoComplete="off"
                className="h-12 tabular-nums"
                placeholder="Rp 0"
                value={price ? rp(price) : ''}
                onChange={(event) => setPrice(digits(event.target.value))}
              />
            </Field>
          )}
          <Field label="Catatan" htmlFor="bahan-catatan">
            <Input
              id="bahan-catatan"
              maxLength={120}
              className="h-12"
              placeholder={kind === 'buang' ? 'Misalnya kedaluwarsa' : ''}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <div className="rounded-xl bg-muted px-4 py-3 text-sm">
            <p className="flex justify-between gap-3">
              <span className="text-muted-foreground">Jumlah dicatat</span>
              <b className="tabular-nums">
                {amountText(quantity, ingredient.unit)}
              </b>
            </p>
            {gap !== null && (
              <p className="mt-1 flex justify-between gap-3">
                <span className="text-muted-foreground">
                  Selisih dari perkiraan
                </span>
                <b className="tabular-nums">
                  {gap > 0 && '+'}
                  {amountText(gap, ingredient.unit)}
                </b>
              </p>
            )}
          </div>
          <Button type="submit" className="h-12 w-full" disabled={saving}>
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
