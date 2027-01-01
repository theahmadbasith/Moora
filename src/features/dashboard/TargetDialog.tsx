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
import { dbWriteMany, type Outlet } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';

/** Target omzet bulanan tiap outlet. Berlaku setiap bulan sampai diubah. */
export default function TargetDialog({
  outlets,
  onClose,
}: {
  outlets: Outlet[];
  onClose: () => void;
}) {
  const [targets, setTargets] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      outlets.map((outlet) => [
        String(outlet.id),
        Number(outlet.salesTarget) || 0,
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const total = Object.values(targets).reduce((sum, value) => sum + value, 0);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const changes = outlets
      .filter(
        (outlet) =>
          targets[String(outlet.id)] !== (Number(outlet.salesTarget) || 0),
      )
      .map((outlet) => ({
        id: outlet.id,
        data: { salesTarget: targets[String(outlet.id)] },
      }));
    setSaving(true);
    try {
      await dbWriteMany('outlets', changes);
      toast.success('Target disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message || 'Target gagal disimpan.');
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Target penjualan</DialogTitle>
          <DialogDescription>
            Per bulan. Kosongkan outlet yang tidak memakai target.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void save(event)} className="space-y-4">
          {outlets.map((outlet) => {
            const id = String(outlet.id);
            return (
              <Field key={id} label={outlet.name} htmlFor={`target-${id}`}>
                <Input
                  id={`target-${id}`}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Rp 0"
                  className="h-12 tabular-nums"
                  value={targets[id] ? rp(targets[id]) : ''}
                  onChange={(event) =>
                    setTargets({ ...targets, [id]: digits(event.target.value) })
                  }
                />
              </Field>
            );
          })}
          {outlets.length > 1 && (
            <p className="flex justify-between rounded-xl bg-muted px-4 py-3 text-sm">
              <span className="text-muted-foreground">Semua outlet</span>
              <b className="tabular-nums">{rp(total)}</b>
            </p>
          )}
          <Button type="submit" className="h-12 w-full" disabled={saving}>
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
