import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Wallet } from 'lucide-react';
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
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { saveExpenseAs, useAttendance } from '@/data/back-office';
import { CASH } from '@/data/payment-methods';
import { useDayStats } from '@/data/use-day-stats';
import { jakartaDate } from '@/domain/dates';
import {
  durationText,
  payExpenseId,
  payRows,
  type Employee,
  type EmployeePay,
  type PayRow,
} from '@/domain/payroll';
import {
  useDbQuery,
  type Expense,
  type ExpenseCategory,
  type PaymentMethod,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';

const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthName = (month: string): string =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

export default function PayrollTab() {
  const { canEdit, canView } = usePermissions();
  // Gaji yang dibayar dicatat sebagai pengeluaran.
  const pays = canEdit('staff') && canEdit('expenses');
  const readsSales = canView('dashboard') || canView('reports');
  const current = jakartaDate().slice(0, 7);
  const [month, setMonth] = useState(current);
  const from = `${month}-01`;
  const to = `${month}-31`;
  const people = useDbQuery<Employee>('employees');
  const rates = useDbQuery<EmployeePay>('employeePay');
  const expenses = useDbQuery<Expense>('expenses');
  const attendance = useAttendance(from, to);
  const stats = useDayStats(from, to);
  const [pay, setPay] = useState<PayRow | null>(null);
  const rows = useMemo(
    () => payRows(people, rates, attendance, stats.rows, month),
    [people, rates, attendance, stats.rows, month],
  );
  const paidOf = (id: string) =>
    expenses.find(
      (e) => String(e.id) === payExpenseId(id, month) && !e.isDeleted,
    );
  const total = rows.reduce((sum, row) => sum + row.total, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Bulan sebelumnya"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <b className="min-w-[9.5rem] text-center">{monthName(month)}</b>
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Bulan berikutnya"
            disabled={month >= current}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Perkiraan gaji{' '}
          <b className="text-lg tabular-nums text-foreground">{rp(total)}</b>
        </p>
      </div>
      {!readsSales && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          Komisi belum bisa dihitung karena akun ini tidak boleh membuka laporan
          penjualan.
        </p>
      )}
      {!rows.length ? (
        <EmptyState
          icon={Wallet}
          title="Belum ada yang dihitung"
          note="Tambahkan karyawan dan catat absensinya lebih dulu."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((row) => {
            const paid = paidOf(row.employee.id);
            return (
              <Card key={row.employee.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">
                      {row.employee.name}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Hadir {row.present}, izin atau sakit {row.leave}, tanpa
                      kabar {row.absent}
                      {row.minutes > 0 &&
                        `, kerja ${durationText(row.minutes)}`}
                    </p>
                  </div>
                  {paid && <StatusPill tone="hijau">Sudah dibayar</StatusPill>}
                </div>
                <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
                  {(
                    [
                      ['Gaji pokok', row.base],
                      ['Uang makan', row.allowance],
                      [`Komisi dari ${rp(row.sales)}`, row.commission],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="tabular-nums">{rp(value)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 border-t pt-2 text-base font-bold">
                    <dt>{paid ? 'Dibayar' : 'Jumlah'}</dt>
                    <dd className="tabular-nums">
                      {rp(paid ? paid.amount : row.total)}
                    </dd>
                  </div>
                </dl>
                {pays && !paid && (
                  <Button
                    className="mt-3 h-11 w-full"
                    disabled={!row.total || !readsSales || stats.loading}
                    onClick={() => setPay(row)}
                  >
                    Bayar gaji
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {pay && (
        <PayDialog row={pay} month={month} onClose={() => setPay(null)} />
      )}
    </div>
  );
}

function PayDialog({
  row,
  month,
  onClose,
}: {
  row: PayRow;
  month: string;
  onClose: () => void;
}) {
  const saved = useDbQuery<PaymentMethod>('paymentMethods');
  const methods = saved.length ? saved : [CASH];
  const categories = useDbQuery<ExpenseCategory>('expenseCategories');
  const [bonus, setBonus] = useState(0);
  const [cut, setCut] = useState(0);
  const [method, setMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const total = row.total + bonus - cut;
  const save = async () => {
    if (total <= 0) return void toast.error('Potongan melebihi gajinya.');
    setBusy(true);
    try {
      await saveExpenseAs(payExpenseId(row.employee.id, month), {
        title: `Gaji ${row.employee.name}, ${monthName(month)}`,
        amount: total,
        date: jakartaDate(),
        outletId: row.employee.outletId,
        categoryId: String(
          categories.find((c) => /gaji/i.test(c.name))?.id ?? '',
        ),
        paymentMethodId: method || String(methods[0].id),
        notes: [
          `Pokok ${rp(row.base)}`,
          `uang makan ${rp(row.allowance)}`,
          `komisi ${rp(row.commission)}`,
          ...(bonus ? [`bonus ${rp(bonus)}`] : []),
          ...(cut ? [`potongan ${rp(cut)}`] : []),
        ].join(', '),
      });
      toast.success('Gaji tercatat di Pengeluaran.');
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
          <DialogTitle>Bayar gaji {row.employee.name}</DialogTitle>
          <DialogDescription>
            {monthName(month)}. Dicatat sebagai pengeluaran, jadi laba bersih
            ikut berkurang.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['pay-bonus', 'Bonus (Rp)', bonus, setBonus],
              ['pay-cut', 'Potongan (Rp)', cut, setCut],
            ] as const
          ).map(([id, label, value, set]) => (
            <Field key={id} label={label} htmlFor={id}>
              <Input
                id={id}
                inputMode="numeric"
                className="h-12 text-base"
                value={value ? value.toLocaleString('id-ID') : ''}
                onChange={(e) => set(digits(e.target.value))}
              />
            </Field>
          ))}
          <Field label="Dibayar dengan" className="col-span-2">
            <SelectBox
              label="Dibayar dengan"
              value={method || String(methods[0].id)}
              onChange={setMethod}
              options={optionsOf(methods)}
            />
          </Field>
        </div>
        <p className="flex items-baseline justify-between border-t pt-3">
          Dibayarkan
          <b className="text-2xl tabular-nums">{rp(total)}</b>
        </p>
        <Button className="h-12 text-base" disabled={busy} onClick={save}>
          {busy && <Loader2 className="animate-spin" />}Catat pembayaran
        </Button>
      </DialogContent>
    </Dialog>
  );
}
