import { useMemo, useState } from 'react';
import {
  CalendarSync,
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, SwitchRow } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ChoiceTiles } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { payBill } from '@/data/back-office';
import { CASH } from '@/data/payment-methods';
import { sortCategories } from '@/domain/categories';
import { jakartaDate } from '@/domain/dates';
import {
  billExpenseId,
  EVERY,
  monthlyOf,
  nextDue,
  type RecurringBill,
} from '@/domain/recurring';
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  useDbQuery,
  type ExpenseCategory,
  type Outlet,
  type PaymentMethod,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';

const day = (iso: string) =>
  new Date(`${iso}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export default function RecurringBills() {
  const edit = usePermissions().canEdit('expenses');
  const rows = useDbQuery<RecurringBill>('recurringBills');
  const outlets = useDbQuery<Outlet>('outlets');
  const [form, setForm] = useState<RecurringBill | 'baru' | null>(null);
  const [pay, setPay] = useState<RecurringBill | null>(null);
  const [remove, setRemove] = useState<RecurringBill | null>(null);
  const today = jakartaDate();
  const list = useMemo(
    () =>
      [...rows].sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          a.nextDate.localeCompare(b.nextDate),
      ),
    [rows],
  );
  const monthly = rows
    .filter((b) => b.isActive)
    .reduce((sum, b) => sum + monthlyOf(b), 0);
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            Perkiraan biaya tetap per bulan
          </p>
          <p className="text-2xl font-bold tabular-nums">{rp(monthly)}</p>
        </div>
        {edit && (
          <Button
            className="h-12 max-sm:w-full"
            onClick={() => setForm('baru')}
          >
            <Plus />
            Tambah tagihan
          </Button>
        )}
      </div>
      {!list.length ? (
        <EmptyState
          icon={CalendarSync}
          title="Belum ada tagihan rutin"
          note="Catat sewa, listrik, atau internet sekali. Saat dibayar, pengeluarannya tercatat sendiri."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((bill) => (
            <Card key={bill.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{bill.title}</h2>
                  <p className="text-lg font-bold tabular-nums">
                    {rp(bill.amount)}
                  </p>
                </div>
                <StatusPill
                  tone={
                    !bill.isActive
                      ? 'netral'
                      : bill.nextDate < today
                        ? 'merah'
                        : bill.nextDate === today
                          ? 'kuning'
                          : 'hijau'
                  }
                >
                  {!bill.isActive
                    ? 'Nonaktif'
                    : bill.nextDate < today
                      ? 'Lewat tempo'
                      : bill.nextDate === today
                        ? 'Hari ini'
                        : 'Terjadwal'}
                </StatusPill>
              </div>
              <p className="flex-1 text-sm text-muted-foreground">
                {EVERY.find((e) => e.value === bill.every)?.label}, jatuh tempo{' '}
                {day(bill.nextDate)}
                <br />
                {outlets.find((o) => String(o.id) === String(bill.outletId))
                  ?.name ?? 'Umum'}
              </p>
              {edit && (
                <div className="flex gap-2 border-t pt-3">
                  <Button
                    className="h-11 flex-1"
                    disabled={!bill.isActive}
                    onClick={() => setPay(bill)}
                  >
                    <Check />
                    Catat bayar
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11"
                    aria-label={`Ubah ${bill.title}`}
                    onClick={() => setForm(bill)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 text-destructive hover:text-destructive"
                    aria-label={`Hapus ${bill.title}`}
                    onClick={() => setRemove(bill)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {form && (
        <BillForm
          bill={form === 'baru' ? null : form}
          outlets={outlets}
          onClose={() => setForm(null)}
        />
      )}
      {pay && <PayForm bill={pay} onClose={() => setPay(null)} />}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.title}?`}
          note="Pengeluaran yang sudah tercatat tetap tersimpan."
          done="Tagihan dihapus."
          onConfirm={() => dbDelete('recurringBills', remove.id)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

function BillForm({
  bill,
  outlets,
  onClose,
}: {
  bill: RecurringBill | null;
  outlets: Outlet[];
  onClose: () => void;
}) {
  const categories = sortCategories(
    useDbQuery<ExpenseCategory>('expenseCategories'),
  );
  const [f, setF] = useState(() => ({
    title: bill?.title ?? '',
    amount: bill?.amount ?? 0,
    categoryId: bill?.categoryId ?? '',
    outletId: String(bill?.outletId ?? ''),
    every: bill?.every ?? ('bulan' as RecurringBill['every']),
    nextDate: bill?.nextDate ?? jakartaDate(),
    isActive: bill?.isActive ?? true,
  }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!f.amount) return void toast.error('Isi jumlah tagihannya.');
    setBusy(true);
    try {
      const data = {
        ...f,
        title: f.title.trim(),
        outletId: f.outletId || null,
        // Tanggal asal hanya berganti bila jatuh temponya memang diubah.
        day:
          bill && bill.nextDate === f.nextDate
            ? bill.day
            : Number(f.nextDate.slice(8)),
      };
      await (bill
        ? dbUpdate('recurringBills', bill.id, data)
        : dbInsert('recurringBills', data));
      toast.success('Tagihan disimpan.');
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
          <DialogTitle>
            {bill ? 'Ubah tagihan' : 'Tagihan rutin baru'}
          </DialogTitle>
          <DialogDescription>
            Pengeluaran baru tercatat setelah Anda menekan Catat bayar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-4">
          <Field
            label="Nama tagihan"
            htmlFor="bill-title"
            className="col-span-2"
          >
            <Input
              id="bill-title"
              required
              maxLength={80}
              className="h-12 text-base"
              value={f.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>
          <Field label="Jumlah (Rp)" htmlFor="bill-amount">
            <Input
              id="bill-amount"
              required
              inputMode="numeric"
              className="h-12 text-base"
              value={f.amount ? f.amount.toLocaleString('id-ID') : ''}
              onChange={(e) => set({ amount: digits(e.target.value) })}
            />
          </Field>
          <Field label="Jatuh tempo">
            <DatePicker
              label="Jatuh tempo"
              value={f.nextDate}
              onChange={(nextDate) => set({ nextDate })}
            />
          </Field>
          <Field label="Berulang" className="col-span-2">
            <ChoiceTiles
              label="Berulang"
              columns={3}
              value={f.every}
              onChange={(every) => set({ every })}
              options={EVERY}
            />
          </Field>
          <Field label="Kategori">
            <SelectBox
              label="Kategori"
              value={f.categoryId}
              onChange={(categoryId) => set({ categoryId })}
              options={[
                ...optionsOf(categories),
                { value: '', label: 'Lainnya' },
              ]}
            />
          </Field>
          <Field label="Outlet">
            <SelectBox
              label="Outlet"
              value={f.outletId}
              onChange={(outletId) => set({ outletId })}
              options={optionsOf(outlets, 'Umum')}
            />
          </Field>
          <SwitchRow
            className="col-span-2"
            label="Aktif"
            checked={f.isActive}
            onChange={(isActive) => set({ isActive })}
          />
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

function PayForm({
  bill,
  onClose,
}: {
  bill: RecurringBill;
  onClose: () => void;
}) {
  const saved = useDbQuery<PaymentMethod>('paymentMethods');
  const methods = saved.length ? saved : [CASH];
  const [amount, setAmount] = useState(bill.amount);
  const [date, setDate] = useState(jakartaDate());
  const [method, setMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!amount) return void toast.error('Isi jumlah yang dibayar.');
    setBusy(true);
    try {
      await payBill(bill.id, nextDue(bill), billExpenseId(bill), {
        title: bill.title,
        amount,
        date,
        categoryId: bill.categoryId,
        outletId: bill.outletId,
        paymentMethodId: method || String(methods[0].id),
        notes: `Tagihan jatuh tempo ${day(bill.nextDate)}`,
      });
      toast.success('Pembayaran tercatat di Pengeluaran.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Bayar {bill.title}</DialogTitle>
          <DialogDescription>
            Jatuh tempo berikutnya {day(nextDue(bill))}.
          </DialogDescription>
        </DialogHeader>
        <Field label="Jumlah dibayar (Rp)" htmlFor="pay-amount">
          <Input
            id="pay-amount"
            inputMode="numeric"
            className="h-12 text-base font-semibold"
            value={amount ? amount.toLocaleString('id-ID') : ''}
            onChange={(e) => setAmount(digits(e.target.value))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal bayar">
            <DatePicker
              label="Tanggal bayar"
              max={jakartaDate()}
              value={date}
              onChange={setDate}
            />
          </Field>
          <Field label="Dibayar dengan">
            <SelectBox
              label="Dibayar dengan"
              value={method || String(methods[0].id)}
              onChange={setMethod}
              options={optionsOf(methods)}
            />
          </Field>
        </div>
        <Button className="h-12 text-base" disabled={busy} onClick={save}>
          {busy && <Loader2 className="animate-spin" />}Catat bayar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
