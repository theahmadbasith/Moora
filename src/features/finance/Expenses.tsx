import { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Tags, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import CategoryManager from '@/components/CategoryManager';
import ConfirmDialog from '@/components/ConfirmDialog';
import RangePicker from '@/components/RangePicker';
import ShareBar from '@/components/charts/ShareBar';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, SectionCard } from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import { CASH } from '@/data/payment-methods';
import { useOutletScope } from '@/data/scope';
import { sortCategories } from '@/domain/categories';
import { jakartaDate } from '@/domain/dates';
import type { Rank } from '@/domain/sales';
import { inRange, presets, type Range } from '@/domain/report';
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  useDbQuery,
  type Expense,
  type ExpenseCategory,
  type Outlet,
  type PaymentMethod,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const FIELD = 'mt-1.5 h-12 w-full rounded-lg border bg-card px-3 text-base';

export default function Expenses() {
  const { canEdit } = usePermissions();
  const edit = canEdit('expenses');
  const scope = useOutletScope();
  const all = useDbQuery<Expense>('expenses');
  const rawCategories = useDbQuery<ExpenseCategory>('expenseCategories');
  const categories = useMemo(
    () => sortCategories(rawCategories),
    [rawCategories],
  );
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const outlets = useDbQuery<Outlet>('outlets');
  const [range, setRange] = useState<Range>(() => presets()[3].range);
  const [category, setCategory] = useState('');
  const [outlet, setOutlet] = useState('');
  const [form, setForm] = useState<Expense | 'baru' | null>(null);
  const [remove, setRemove] = useState<Expense | null>(null);
  const [manage, setManage] = useState(false);

  const categoryOf = (e: Expense) =>
    categories.find((c) => String(c.id) === String(e.categoryId));
  const list = all
    .filter(
      (e) =>
        !e.isDeleted &&
        inRange(e.date, range) &&
        (!category || String(e.categoryId) === category) &&
        (!outlet || String(e.outletId ?? '') === outlet),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    );
  const total = list.reduce(
    (sum, expense) => sum + (Number(expense.amount) || 0),
    0,
  );
  const ranks = useMemo(() => {
    const sums = new Map<string, Rank>();
    for (const expense of list) {
      const name =
        categories.find(
          (item) => String(item.id) === String(expense.categoryId),
        )?.name ?? 'Lainnya';
      const row = sums.get(name) ?? {
        key: name,
        label: name,
        value: 0,
        count: 0,
      };
      sums.set(name, {
        ...row,
        value: row.value + (Number(expense.amount) || 0),
        count: row.count + 1,
      });
    }
    return [...sums.values()].sort((a, b) => b.value - a.value);
  }, [list, categories]);
  const days = new Map<string, Expense[]>();
  for (const expense of list) {
    const day = expense.date.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), expense]);
  }

  return (
    <div className="space-y-4 pb-10">
      <RangePicker value={range} onChange={setRange} />
      <div className="grid grid-cols-2 gap-2 md:flex">
        <SelectBox
          label="Kategori"
          className={cn(
            'md:w-52',
            (scope || outlets.length < 2) && 'max-md:col-span-2',
          )}
          value={category}
          onChange={setCategory}
          options={optionsOf(categories, 'Semua kategori')}
        />
        {!scope && outlets.length > 1 && (
          <SelectBox
            label="Outlet"
            className="md:w-52"
            value={outlet}
            onChange={setOutlet}
            options={optionsOf(outlets, 'Semua outlet')}
          />
        )}
        {edit && (
          <>
            <Button
              variant="outline"
              className="h-12 md:ml-auto"
              onClick={() => setManage(true)}
            >
              <Tags />
              Kategori
            </Button>
            <Button
              className="h-12 max-sm:px-3"
              onClick={() => setForm('baru')}
            >
              <Plus />
              Catat <span className="max-sm:sr-only">pengeluaran</span>
            </Button>
          </>
        )}
      </div>
      {!list.length ? (
        <EmptyState
          icon={Wallet}
          title={all.length ? 'Tidak ada pengeluaran' : 'Belum ada pengeluaran'}
          note={
            all.length
              ? 'Ubah periode, kategori, atau outlet.'
              : 'Catat biaya operasional supaya laba bersih di laporan tepat.'
          }
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-4 max-lg:order-2">
            {[...days].map(([day, rows]) => (
              <section key={day}>
                <h2 className="flex items-baseline justify-between gap-3 px-1 pb-2 text-sm font-semibold">
                  {new Date(`${day}T12:00:00+07:00`).toLocaleDateString(
                    'id-ID',
                    { weekday: 'long', day: 'numeric', month: 'long' },
                  )}
                  <span className="shrink-0 font-medium tabular-nums text-muted-foreground">
                    {rp(
                      rows.reduce(
                        (sum, expense) => sum + (Number(expense.amount) || 0),
                        0,
                      ),
                    )}
                  </span>
                </h2>
                <Card className="overflow-hidden">
                  <ul className="divide-y">
                    {rows.map((expense) => {
                      const kind = categoryOf(expense);
                      const method = methods.find(
                        (item) =>
                          String(item.id) === String(expense.paymentMethodId),
                      )?.name;
                      const where = outlets.find(
                        (item) => String(item.id) === String(expense.outletId),
                      )?.name;
                      return (
                        <li
                          key={String(expense.id)}
                          className="flex items-center gap-3 py-3 pl-3.5 pr-2"
                        >
                          <span
                            aria-hidden="true"
                            className="grid size-11 shrink-0 place-items-center rounded-xl text-xl"
                            style={{
                              background: `${kind?.color ?? '#6B7280'}22`,
                            }}
                          >
                            {kind?.icon ?? '📦'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold leading-snug">
                              {expense.title}
                            </p>
                            <p className="truncate text-[13px] text-muted-foreground">
                              {[kind?.name ?? 'Lainnya', method, where]
                                .filter(Boolean)
                                .join(', ')}
                            </p>
                            {expense.notes && (
                              <p className="line-clamp-2 text-[13px]">
                                {expense.notes}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end sm:flex-row sm:items-center sm:gap-2">
                            <b className="pr-2 tabular-nums sm:pr-0">
                              {rp(expense.amount)}
                            </b>
                            {edit && (
                              <div className="flex">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-10"
                                  aria-label={`Ubah ${expense.title}`}
                                  onClick={() => setForm(expense)}
                                >
                                  <Pencil />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-10 text-destructive hover:text-destructive"
                                  aria-label={`Hapus ${expense.title}`}
                                  onClick={() => setRemove(expense)}
                                >
                                  <Trash2 />
                                </Button>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </section>
            ))}
          </div>
          <div className="lg:sticky lg:top-0">
            <SectionCard
              title="Total pengeluaran"
              note={`${list.length} catatan`}
            >
              <p className="mb-4 break-words text-3xl font-bold leading-none tracking-tight tabular-nums">
                {rp(total)}
              </p>
              <ShareBar
                rows={ranks}
                label="Pengeluaran per kategori"
                empty=""
              />
            </SectionCard>
          </div>
        </div>
      )}
      {form && (
        <Form
          expense={form === 'baru' ? null : form}
          categories={categories}
          methods={methods.length ? methods : [CASH]}
          outlets={outlets}
          scope={scope}
          onClose={() => setForm(null)}
        />
      )}
      {manage && (
        <CategoryManager
          table="expenseCategories"
          title="Kategori pengeluaran"
          note="Dipakai untuk mengelompokkan biaya di laporan."
          categories={categories}
          onClose={() => setManage(false)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.title}?`}
          note={`Pengeluaran ${rp(remove.amount)} tidak lagi dihitung di laporan.`}
          done="Pengeluaran dihapus."
          onConfirm={() => dbDelete('expenses', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

interface FormProps {
  expense: Expense | null;
  categories: ExpenseCategory[];
  methods: PaymentMethod[];
  outlets: Outlet[];
  scope: string | null;
  onClose: () => void;
}

function Form({
  expense: old,
  categories,
  methods,
  outlets,
  scope,
  onClose,
}: FormProps) {
  const [f, setF] = useState(() => ({
    title: old?.title ?? '',
    amount: old?.amount ?? 0,
    date: old?.date.slice(0, 10) ?? jakartaDate(),
    notes: old?.notes ?? '',
    categoryId: String(old?.categoryId ?? categories[0]?.id ?? ''),
    paymentMethodId: String(old?.paymentMethodId ?? methods[0].id),
    outletId: String(
      (old
        ? old.outletId
        : (scope ?? localStorage.getItem('moora_active_outlet_id'))) ?? '',
    ),
  }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF({ ...f, ...part });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.amount) return void toast.error('Isi jumlah uangnya.');
    const data = {
      ...f,
      title: f.title.trim(),
      notes: f.notes.trim(),
      outletId: f.outletId || null,
    };
    setBusy(true);
    try {
      await (old
        ? dbUpdate('expenses', old.id!, data)
        : dbInsert('expenses', {
            ...data,
            createdAt: new Date().toISOString(),
          }));
      toast.success('Pengeluaran disimpan.');
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Pengeluaran gagal disimpan.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>
            {old ? 'Ubah pengeluaran' : 'Catat pengeluaran'}
          </DialogTitle>
          <DialogDescription>
            Uang yang diambil dari laci saat shift dicatat di Shift & Kas.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={save}
          className="grid grid-cols-2 gap-4 text-sm font-medium"
        >
          <label className="col-span-2">
            Untuk apa
            <Input
              required
              maxLength={120}
              className={FIELD}
              value={f.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </label>
          <label>
            Jumlah (Rp)
            <Input
              required
              inputMode="numeric"
              className={FIELD}
              value={f.amount ? f.amount.toLocaleString('id-ID') : ''}
              onChange={(e) => set({ amount: digits(e.target.value) })}
            />
          </label>
          <label>
            Tanggal
            <DatePicker
              label="Tanggal"
              max={jakartaDate()}
              className="mt-1.5"
              value={f.date}
              onChange={(date) => set({ date })}
            />
          </label>
          <label>
            Kategori
            <SelectBox
              label="Kategori"
              className="mt-1.5"
              value={f.categoryId}
              onChange={(value) => set({ categoryId: value })}
              options={[
                ...optionsOf(categories),
                { value: '', label: 'Lainnya' },
              ]}
            />
          </label>
          <label>
            Dibayar dengan
            <SelectBox
              label="Dibayar dengan"
              className="mt-1.5"
              value={f.paymentMethodId}
              onChange={(value) => set({ paymentMethodId: value })}
              options={optionsOf(methods)}
            />
          </label>
          {!scope && (
            <label className="col-span-2">
              Outlet
              <SelectBox
                label="Outlet"
                className="mt-1.5"
                value={f.outletId}
                onChange={(value) => set({ outletId: value })}
                options={optionsOf(outlets, 'Umum, bukan outlet tertentu')}
              />
            </label>
          )}
          <label className="col-span-2">
            Catatan
            <Textarea
              rows={2}
              className="mt-1.5 text-base"
              value={f.notes}
              onChange={(e) => set({ notes: e.target.value })}
            />
          </label>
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
