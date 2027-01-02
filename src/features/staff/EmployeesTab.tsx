import { useState } from 'react';
import { Loader2, Pencil, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
import { saveEmployee } from '@/data/back-office';
import type { Employee, EmployeePay } from '@/domain/payroll';
import { pinProblem } from '@/domain/pin';
import PinField from '@/features/outlets/PinField';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';

export default function EmployeesTab() {
  const edit = usePermissions().canEdit('staff');
  const people = useDbQuery<Employee>('employees');
  const pays = useDbQuery<EmployeePay>('employeePay');
  const outlets = useDbQuery<Outlet>('outlets');
  const [form, setForm] = useState<Employee | 'baru' | null>(null);
  const payOf = (id: string) => pays.find((p) => p.id === id);
  const list = [...people].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Gaji hanya terlihat oleh owner dan admin.
        </p>
        {edit && (
          <Button
            className="h-12 max-sm:w-full"
            onClick={() => setForm('baru')}
          >
            <Plus />
            Tambah karyawan
          </Button>
        )}
      </div>
      {!list.length ? (
        <EmptyState
          icon={Users}
          title="Belum ada karyawan"
          note="Tambahkan karyawan supaya absensi, gaji, dan komisinya bisa dihitung."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((person) => {
            const pay = payOf(person.id);
            return (
              <Card key={person.id} className="flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1 text-sm">
                  <h2 className="truncate text-base font-semibold">
                    {person.name}
                  </h2>
                  <p className="truncate text-muted-foreground">
                    {[
                      person.position,
                      outlets.find(
                        (o) => String(o.id) === String(person.outletId),
                      )?.name,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {pay && (
                    <p className="mt-2 tabular-nums">
                      {rp(pay.amount)}{' '}
                      {pay.type === 'harian' ? 'per hari' : 'per bulan'}
                      {pay.commission > 0 &&
                        `, komisi ${pay.commission.toLocaleString('id-ID')}%`}
                    </p>
                  )}
                  {person.isActive && !person.loginEmail && (
                    <StatusPill tone="kuning" className="mt-2">
                      PIN absen belum dibuat
                    </StatusPill>
                  )}
                  {!person.isActive && (
                    <StatusPill className="mt-2">Nonaktif</StatusPill>
                  )}
                </div>
                {edit && (
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label={`Ubah ${person.name}`}
                    onClick={() => setForm(person)}
                  >
                    <Pencil />
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {form && (
        <EmployeeForm
          person={form === 'baru' ? null : form}
          pay={form === 'baru' ? undefined : payOf(form.id)}
          outlets={outlets}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}

/** Persen komisi boleh pecahan, misalnya 1,5. */
const percentOf = (text: string): number =>
  Math.min(100, Math.max(0, Number(text.replace(',', '.')) || 0));

function EmployeeForm({
  person,
  pay,
  outlets,
  onClose,
}: {
  person: Employee | null;
  pay?: EmployeePay;
  outlets: Outlet[];
  onClose: () => void;
}) {
  const [f, setF] = useState(() => ({
    name: person?.name ?? '',
    position: person?.position ?? '',
    phone: person?.phone ?? '',
    outletId: String(person?.outletId ?? outlets[0]?.id ?? ''),
    isActive: person?.isActive ?? true,
  }));
  const [p, setP] = useState(() => ({
    type: pay?.type ?? ('harian' as EmployeePay['type']),
    amount: pay?.amount ?? 0,
    allowance: pay?.allowance ?? 0,
    commission: pay?.commission ? pay.commission.toLocaleString('id-ID') : '',
  }));
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!f.outletId) return void toast.error('Pilih outletnya.');
    const problem = pin || !person?.loginEmail ? pinProblem(pin) : null;
    if (problem) return void toast.error(problem);
    setBusy(true);
    try {
      await saveEmployee(
        person?.id ?? crypto.randomUUID(),
        {
          ...f,
          name: f.name.trim(),
          position: f.position.trim(),
          phone: f.phone.trim(),
        },
        { ...p, commission: percentOf(p.commission) },
        pin,
      );
      toast.success('Karyawan disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const money = (
    id: string,
    label: string,
    value: number,
    onChange: (value: number) => void,
  ) => (
    <Field label={label} htmlFor={id}>
      <Input
        id={id}
        inputMode="numeric"
        className="h-12 text-base"
        value={value ? value.toLocaleString('id-ID') : ''}
        onChange={(e) => onChange(digits(e.target.value))}
      />
    </Field>
  );
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>
            {person ? 'Ubah karyawan' : 'Karyawan baru'}
          </DialogTitle>
          <DialogDescription>
            Komisi dihitung dari penjualan outlet pada hari karyawan hadir.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-4">
          <Field label="Nama" htmlFor="emp-name" className="col-span-2">
            <Input
              id="emp-name"
              required
              maxLength={80}
              className="h-12 text-base"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>
          <Field label="Jabatan" htmlFor="emp-position">
            <Input
              id="emp-position"
              maxLength={60}
              className="h-12 text-base"
              value={f.position}
              onChange={(e) => setF({ ...f, position: e.target.value })}
            />
          </Field>
          <Field label="Nomor WhatsApp" htmlFor="emp-phone">
            <Input
              id="emp-phone"
              inputMode="tel"
              maxLength={20}
              className="h-12 text-base"
              value={f.phone}
              onChange={(e) => setF({ ...f, phone: e.target.value })}
            />
          </Field>
          <Field label="Outlet" className="col-span-2">
            <SelectBox
              label="Outlet"
              value={f.outletId}
              onChange={(outletId) => setF({ ...f, outletId })}
              options={optionsOf(outlets)}
            />
          </Field>
          <div className="col-span-2">
            <PinField
              id="emp-pin"
              existing={!!person?.loginEmail}
              note="Untuk absen masuk dan pulang. Beri tahu hanya ke karyawannya."
              value={pin}
              onChange={setPin}
            />
          </div>
          <Field label="Gaji pokok dihitung" className="col-span-2">
            <ChoiceTiles
              label="Gaji pokok dihitung"
              columns={2}
              value={p.type}
              onChange={(type) => setP({ ...p, type })}
              options={[
                { value: 'harian', label: 'Per hari hadir' },
                { value: 'bulanan', label: 'Per bulan' },
              ]}
            />
          </Field>
          {money('emp-pay', 'Gaji pokok (Rp)', p.amount, (amount) =>
            setP({ ...p, amount }),
          )}
          {money(
            'emp-allowance',
            'Uang makan per hari (Rp)',
            p.allowance,
            (allowance) => setP({ ...p, allowance }),
          )}
          <Field
            label="Komisi penjualan (%)"
            htmlFor="emp-commission"
            className="col-span-2"
          >
            <Input
              id="emp-commission"
              inputMode="decimal"
              className="h-12 text-base"
              placeholder="0"
              value={p.commission}
              onChange={(e) =>
                setP({
                  ...p,
                  commission: e.target.value.replace(/[^\d.,]/g, ''),
                })
              }
            />
          </Field>
          <SwitchRow
            className="col-span-2"
            label="Masih bekerja"
            note="Karyawan nonaktif tidak muncul di absensi."
            checked={f.isActive}
            onChange={(isActive) => setF({ ...f, isActive })}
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
