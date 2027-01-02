import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Textarea } from '@/components/ui/textarea';
import { jakartaDate } from '@/domain/dates';
import { dbInsert, type Outlet } from '@/hooks/db-hooks';
import { digits } from '@/lib/money';

export default function ReceivableForm({
  outlets,
  scope,
  onClose,
}: {
  outlets: Outlet[];
  scope: string | null;
  onClose: () => void;
}) {
  const [f, setF] = useState(() => ({
    customer: '',
    phone: '',
    total: 0,
    date: jakartaDate(),
    dueDate: '',
    note: '',
    outletId:
      scope ??
      localStorage.getItem('moora_active_outlet_id') ??
      String(outlets[0]?.id ?? ''),
  }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!f.total) return void toast.error('Isi jumlah piutangnya.');
    if (!outlets.some((o) => String(o.id) === f.outletId))
      return void toast.error('Pilih outletnya.');
    if (f.dueDate && f.dueDate < f.date)
      return void toast.error('Jatuh tempo lebih awal dari tanggal nota.');
    setBusy(true);
    try {
      await dbInsert('receivables', {
        ...f,
        customer: f.customer.trim(),
        phone: f.phone.trim(),
        note: f.note.trim(),
        number: `PT/${f.date.slice(2).split('-').join('')}/${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
        lines: [],
        payments: [],
        isVoid: false,
      });
      toast.success('Piutang dicatat.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Catat piutang</DialogTitle>
          <DialogDescription>
            Piutang dihitung terpisah dan tidak ikut laporan penjualan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-4">
          <Field
            label="Nama pelanggan"
            htmlFor="rc-name"
            className="col-span-2"
          >
            <Input
              id="rc-name"
              required
              maxLength={80}
              className="h-12 text-base"
              value={f.customer}
              onChange={(e) => set({ customer: e.target.value })}
            />
          </Field>
          <Field label="Nomor WhatsApp" htmlFor="rc-phone">
            <Input
              id="rc-phone"
              inputMode="tel"
              maxLength={20}
              className="h-12 text-base"
              value={f.phone}
              onChange={(e) => set({ phone: e.target.value })}
            />
          </Field>
          <Field label="Jumlah (Rp)" htmlFor="rc-total">
            <Input
              id="rc-total"
              required
              inputMode="numeric"
              className="h-12 text-base font-semibold"
              value={f.total ? f.total.toLocaleString('id-ID') : ''}
              onChange={(e) => set({ total: digits(e.target.value) })}
            />
          </Field>
          <Field label="Tanggal nota">
            <DatePicker
              label="Tanggal nota"
              max={jakartaDate()}
              value={f.date}
              onChange={(date) => set({ date })}
            />
          </Field>
          <Field label="Jatuh tempo">
            <DatePicker
              label="Jatuh tempo"
              clearable
              placeholder="Tanpa tempo"
              value={f.dueDate}
              onChange={(dueDate) => set({ dueDate })}
            />
          </Field>
          {!scope && (
            <Field label="Outlet" className="col-span-2">
              <SelectBox
                label="Outlet"
                value={f.outletId}
                onChange={(outletId) => set({ outletId })}
                options={optionsOf(outlets)}
              />
            </Field>
          )}
          <Field label="Catatan" htmlFor="rc-note" className="col-span-2">
            <Textarea
              id="rc-note"
              rows={2}
              className="text-base"
              value={f.note}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
          <Button
            type="submit"
            className="col-span-2 h-12 text-base"
            disabled={busy}
          >
            {busy && <Loader2 className="animate-spin" />}Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
