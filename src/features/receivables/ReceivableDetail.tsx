import { useState } from 'react';
import { Ban, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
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
import { SelectBox } from '@/components/ui/select-box';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { addReceivablePayment } from '@/data/back-office';
import { CASH } from '@/data/payment-methods';
import {
  owedOf,
  paidOf,
  paymentProblem,
  type Receivable,
} from '@/domain/receivable';
import { phoneKey } from '@/domain/customers';
import { dbUpdate, useDbQuery, type PaymentMethod } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import { shortDay } from './short-day';

export default function ReceivableDetail({
  row,
  outlet,
  edit,
  onClose,
}: {
  row: Receivable;
  outlet: string;
  edit: boolean;
  onClose: () => void;
}) {
  const { authData, role } = usePermissions();
  const saved = useDbQuery<PaymentMethod>('paymentMethods');
  const methods = [
    ...new Set((saved.length ? saved : [CASH]).map((m) => m.name)),
  ];
  const owed = owedOf(row);
  const [amount, setAmount] = useState(owed);
  const [method, setMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);

  const pay = async (event: React.FormEvent) => {
    event.preventDefault();
    const wrong = paymentProblem(row, amount);
    if (wrong) return void toast.error(wrong);
    setBusy(true);
    try {
      await addReceivablePayment(row.id, {
        amount,
        method: method || methods[0],
        date: new Date().toISOString(),
        by: authData.name || authData.username || '-',
      });
      toast.success(amount === owed ? 'Piutang lunas.' : 'Pembayaran dicatat.');
      setAmount(owed - amount);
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
          <DialogTitle>{row.customer || 'Tanpa nama'}</DialogTitle>
          <DialogDescription>
            {[row.number, outlet, shortDay(row.date)].join(', ')}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/60 p-3 text-center">
          {(
            [
              ['Total', row.total],
              ['Dibayar', paidOf(row)],
              ['Sisa', owed],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-bold tabular-nums">{rp(value)}</dd>
            </div>
          ))}
        </dl>
        {row.dueDate && (
          <p className="text-sm">Jatuh tempo {shortDay(row.dueDate)}</p>
        )}
        {row.note && <p className="text-sm">{row.note}</p>}
        {!!row.lines.length && (
          <ul className="divide-y rounded-xl border px-3 text-sm">
            {row.lines.map((line, i) => (
              <li key={i} className="flex justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  {line.qty} x {line.name}
                </span>
                <span className="shrink-0 tabular-nums">{rp(line.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        {!!row.payments.length && (
          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Pembayaran</h3>
            <ul className="divide-y rounded-xl border px-3 text-sm">
              {row.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2.5">
                  <span className="min-w-0 text-muted-foreground">
                    {shortDay(p.date)}, {p.method}, {p.by}
                  </span>
                  <b className="shrink-0 tabular-nums">{rp(p.amount)}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
        {owed > 0 && edit && (
          <form onSubmit={pay} className="grid grid-cols-2 gap-3 border-t pt-4">
            <Field label="Diterima (Rp)" htmlFor="rc-pay">
              <Input
                id="rc-pay"
                inputMode="numeric"
                className="h-12 text-base font-semibold"
                value={amount ? amount.toLocaleString('id-ID') : ''}
                onChange={(e) => setAmount(digits(e.target.value))}
              />
            </Field>
            <Field label="Metode">
              <SelectBox
                label="Metode pembayaran"
                value={method || methods[0]}
                onChange={setMethod}
                options={methods.map((name) => ({ value: name, label: name }))}
              />
            </Field>
            <Button
              type="submit"
              className="col-span-2 h-12 text-base"
              disabled={busy}
            >
              {busy && <Loader2 className="animate-spin" />}Terima pembayaran
            </Button>
          </form>
        )}
        {owed > 0 && (row.phone || role === 'admin') && (
          <div className="flex gap-2">
            {row.phone && (
              <Button asChild variant="outline" className="h-11 flex-1">
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/${phoneKey(row.phone)}?text=${encodeURIComponent(
                    `Halo ${row.customer}, kami mengingatkan sisa tagihan ${row.number} sebesar ${rp(owed)}${row.dueDate ? `, jatuh tempo ${shortDay(row.dueDate)}` : ''}. Terima kasih.`,
                  )}`}
                >
                  <WhatsAppIcon />
                  Ingatkan
                </a>
              </Button>
            )}
            {role === 'admin' && (
              <Button
                variant="outline"
                className="h-11 flex-1 text-destructive hover:text-destructive"
                onClick={() => setCancel(true)}
              >
                <Ban />
                Batalkan
              </Button>
            )}
          </div>
        )}
        {cancel && (
          <ConfirmDialog
            title="Batalkan piutang ini?"
            note={`Sisa ${rp(owed)} tidak akan ditagih lagi. Pembayaran yang sudah diterima tetap tercatat.`}
            action="Batalkan piutang"
            done="Piutang dibatalkan."
            onConfirm={() => dbUpdate('receivables', row.id, { isVoid: true })}
            onClose={() => setCancel(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
