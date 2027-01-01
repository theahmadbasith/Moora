import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { rp } from '@/lib/money';
import { openDrawer } from '@/lib/printer';
import { cn } from '@/lib/utils';
import MoneyInput from './MoneyInput';
import { useShiftActions, type Shift } from './use-shift';

export function OpenShiftDialog({
  outlet,
  lastCash,
  onClose,
}: {
  outlet: { id: string; name: string };
  lastCash?: number;
  onClose: () => void;
}) {
  const { open, busy } = useShiftActions();
  const [cash, setCash] = useState<number | null>(null);
  const submit = async () => {
    if (cash !== null && (await open(outlet, cash))) {
      toast.success('Shift dibuka.');
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Buka shift {outlet.name}</DialogTitle>
          <DialogDescription>
            Hitung uang di laci sebelum mulai berjualan.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <MoneyInput
            id="modal-awal"
            label="Modal awal"
            value={cash}
            onChange={setCash}
          />
          <div className="flex flex-wrap gap-2">
            {[
              ...new Set(
                [lastCash, 0, 100_000, 200_000, 500_000].filter(
                  (n): n is number => n !== undefined,
                ),
              ),
            ].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCash(n)}
                className="h-11 rounded-full border px-4 text-sm font-medium tabular-nums hover:bg-accent"
              >
                {rp(n)}
              </button>
            ))}
          </div>
          <Button
            type="submit"
            className="h-14 w-full text-base"
            disabled={busy || cash === null}
          >
            Buka shift
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CashMoveDialog({
  shift,
  onClose,
}: {
  shift: Shift;
  onClose: () => void;
}) {
  const { move, busy, canLogExpense } = useShiftActions();
  const [type, setType] = useState<'out' | 'in'>('out');
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [expense, setExpense] = useState(true);
  const submit = async () => {
    if (!amount || !note.trim()) {
      toast.error(amount ? 'Tulis keperluannya.' : 'Isi jumlah uang.');
      return;
    }
    if (
      await move(shift, type, amount, note.trim(), canLogExpense && expense)
    ) {
      void openDrawer();
      toast.success(
        type === 'out'
          ? `Kas keluar ${rp(amount)} dicatat.`
          : `Kas masuk ${rp(amount)} dicatat.`,
      );
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Kas kecil</DialogTitle>
          <DialogDescription>
            Uang yang keluar atau masuk laci di luar penjualan.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div
            role="radiogroup"
            aria-label="Jenis kas"
            className="grid grid-cols-2 gap-2"
          >
            {(
              [
                ['out', 'Kas keluar', ArrowUpRight],
                ['in', 'Kas masuk', ArrowDownLeft],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={type === id}
                onClick={() => setType(id)}
                className={cn(
                  'flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-medium',
                  type === id
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground',
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>
          <MoneyInput
            id="kas-jumlah"
            label="Jumlah"
            value={amount}
            onChange={setAmount}
          />
          <div className="space-y-2">
            <Label htmlFor="kas-keperluan">Keperluan</Label>
            <Input
              id="kas-keperluan"
              className="h-12 text-base"
              maxLength={80}
              placeholder={
                type === 'out'
                  ? 'Misalnya beli es batu'
                  : 'Misalnya tambah uang receh'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {type === 'out' && canLogExpense && (
            <label className="flex items-center justify-between gap-4 rounded-xl border p-3.5 text-sm">
              <span>
                Catat juga di Pengeluaran
                <span className="block text-muted-foreground">
                  Mengurangi laba di laporan
                </span>
              </span>
              <Switch checked={expense} onCheckedChange={setExpense} />
            </label>
          )}
          <Button
            type="submit"
            className="h-14 w-full text-base"
            disabled={busy}
          >
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
