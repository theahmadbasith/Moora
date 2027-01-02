import { useState } from 'react';
import { AmountField, type AmountType } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { presetPrice, type Preset } from '@/domain/channels';
import type { Product } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';

const DIRECTIONS = [
  { value: 'naik', label: 'Naikkan harga' },
  { value: 'turun', label: 'Turunkan harga' },
] as const;

/** Mengisi harga semua menu yang sedang tampil sekaligus. */
export default function PresetDialog({
  app,
  count,
  example,
  onApply,
  onClose,
}: {
  app: string;
  count: number;
  example?: Product;
  onApply: (rule: Preset | null) => void;
  onClose: () => void;
}) {
  const [direction, setDirection] = useState<Preset['direction']>('naik');
  const [type, setType] = useState<AmountType>('percentage');
  const [value, setValue] = useState(0);
  const rule: Preset = { direction, type, value };
  const apply = (next: Preset | null) => {
    onApply(next);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>Atur harga sekaligus</DialogTitle>
          <DialogDescription>
            Berlaku untuk {count} menu yang sedang tampil di {app}, dihitung
            dari harga outlet.
          </DialogDescription>
        </DialogHeader>
        <Segmented
          label="Arah harga"
          value={direction}
          options={DIRECTIONS}
          onChange={setDirection}
          fill
        />
        <AmountField
          id="besar-perubahan"
          label="Besar perubahan"
          type={type}
          value={value}
          onChange={(unit, amount) => {
            setType(unit);
            setValue(amount);
          }}
        />
        {example && value > 0 && (
          <p className="rounded-xl bg-muted px-3.5 py-3 text-sm">
            {example.name}: {rp(example.price)} menjadi{' '}
            <b className="tabular-nums">
              {rp(presetPrice(example.price, rule))}
            </b>
          </p>
        )}
        <div className="grid gap-2">
          <Button
            className="h-12 text-base"
            disabled={!value}
            onClick={() => apply(rule)}
          >
            Terapkan
          </Button>
          <Button variant="ghost" className="h-12" onClick={() => apply(null)}>
            Hapus harga khusus
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
