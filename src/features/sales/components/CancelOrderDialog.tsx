import { useState } from 'react';
import { Loader2, TriangleAlert } from 'lucide-react';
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
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';

const REASONS = [
  'Pelanggan batal',
  'Salah input',
  'Menu habis',
  'Pesanan ganda',
];
const OTHER = 'Alasan lain';

interface Props {
  order: Transaction;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

/** Pembatalan selalu beralasan, karena tercatat di laporan dan mengembalikan stok. */
export default function CancelOrderDialog({
  order,
  onConfirm,
  onClose,
}: Props) {
  const [choice, setChoice] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const reason = choice === OTHER ? text.trim() : choice;
  const received =
    order.status === 'lunas' ? order.total : Number(order.paymentAmount) || 0;
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm(reason);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Batalkan {order.queueNumber ?? order.receiptNumber}?
          </DialogTitle>
          <DialogDescription>
            Stok dikembalikan dan pembatalan tercatat di laporan. Ini tidak bisa
            diurungkan.
          </DialogDescription>
        </DialogHeader>
        {received > 0 && (
          <p className="flex gap-3 rounded-xl bg-amber-100 p-3.5 text-sm text-amber-950 dark:bg-amber-500/15 dark:text-amber-100">
            <TriangleAlert className="size-5 shrink-0" />
            Pelanggan sudah membayar {rp(received)}. Kembalikan uangnya.
          </p>
        )}
        <ChoiceTiles
          className="[&>*:last-child]:col-span-2"
          label="Alasan pembatalan"
          value={choice}
          onChange={setChoice}
          options={[...REASONS, OTHER].map((value) => ({
            value,
            label: value,
          }))}
        />
        {choice === OTHER && (
          <Field label="Tulis alasannya" htmlFor="alasan-batal">
            <Input
              id="alasan-batal"
              className="h-12"
              maxLength={120}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            className="h-12"
            disabled={busy}
            onClick={onClose}
          >
            Tidak jadi
          </Button>
          <Button
            variant="destructive"
            className="h-12"
            disabled={busy || !reason}
            onClick={() => void confirm()}
          >
            {busy && <Loader2 className="animate-spin" />}Batalkan pesanan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
