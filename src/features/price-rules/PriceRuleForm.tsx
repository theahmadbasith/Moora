import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import ProductPicker from '@/components/ProductPicker';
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
import { SelectBox } from '@/components/ui/select-box';
import {
  DAY_NAMES,
  priceRuleProblem,
  type PriceRule,
} from '@/domain/price-rule';
import {
  dbInsert,
  dbUpdate,
  type Category,
  type Outlet,
  type Product,
} from '@/hooks/db-hooks';
import { digits } from '@/lib/money';
import { cn } from '@/lib/utils';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const TIMES = Array.from({ length: 48 }, (_, i) => {
  const value = `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  return { value, label: value };
});

const EMPTY: PriceRule = {
  name: '',
  type: 'percentage',
  value: 0,
  scope: 'product',
  targetIds: [],
  outletIds: [],
  days: [],
  from: '',
  until: '',
  start: '',
  end: '',
  isActive: true,
};

export default function PriceRuleForm({
  rule,
  products,
  categories,
  outlets,
  onClose,
}: {
  rule: PriceRule | null;
  products: Product[];
  categories: Category[];
  outlets: Outlet[];
  onClose: () => void;
}) {
  const [f, setF] = useState<PriceRule>(() => ({ ...EMPTY, ...rule }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<PriceRule>) =>
    setF((was) => ({ ...was, ...part }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const data = { ...f, name: f.name.trim() };
    const wrong = priceRuleProblem(data);
    if (wrong) return void toast.error(wrong);
    setBusy(true);
    try {
      await (rule
        ? dbUpdate('priceRules', rule.id!, data)
        : dbInsert('priceRules', data));
      toast.success('Harga terjadwal disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>
            {rule ? 'Ubah harga terjadwal' : 'Harga terjadwal baru'}
          </DialogTitle>
          <DialogDescription>
            Bila beberapa jadwal kena produk yang sama, harga terendah yang
            dipakai.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <Field label="Nama" htmlFor="rule-name">
            <Input
              id="rule-name"
              required
              maxLength={60}
              className="h-12 text-base"
              placeholder="Jam tenang"
              value={f.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Jenis harga">
            <ChoiceTiles
              label="Jenis harga"
              columns={3}
              value={f.type}
              onChange={(type) => set({ type, value: 0 })}
              options={[
                { value: 'percentage', label: 'Potongan %' },
                { value: 'nominal', label: 'Potongan Rp' },
                { value: 'price', label: 'Harga khusus' },
              ]}
            />
          </Field>
          <Field
            label={
              f.type === 'percentage'
                ? 'Besar potongan (%)'
                : f.type === 'nominal'
                  ? 'Besar potongan (Rp)'
                  : 'Harga selama jadwal (Rp)'
            }
            htmlFor="rule-value"
          >
            <Input
              id="rule-value"
              required
              inputMode="numeric"
              className="h-12 text-base font-semibold tabular-nums"
              value={f.value ? f.value.toLocaleString('id-ID') : ''}
              onChange={(e) => {
                const value = digits(e.target.value);
                set({
                  value: f.type === 'percentage' ? Math.min(100, value) : value,
                });
              }}
            />
          </Field>
          <Field label="Berlaku untuk">
            <ChoiceTiles
              label="Berlaku untuk"
              columns={3}
              value={f.scope}
              onChange={(scope) => set({ scope, targetIds: [] })}
              options={[
                { value: 'product', label: 'Produk' },
                { value: 'category', label: 'Kategori' },
                { value: 'all', label: 'Semua' },
              ]}
            />
            {f.scope !== 'all' && (
              <ProductPicker
                className="mt-2"
                label={f.scope === 'product' ? 'Cari produk' : 'Cari kategori'}
                choices={f.scope === 'product' ? products : categories}
                value={f.targetIds}
                onChange={(targetIds) => set({ targetIds })}
              />
            )}
          </Field>
          <Field label="Hari" note="Tanpa pilihan berarti setiap hari.">
            <div
              role="group"
              aria-label="Hari"
              className="grid grid-cols-7 gap-1.5"
            >
              {WEEK.map((d) => {
                const on = f.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set({
                        days: on
                          ? f.days.filter((x) => x !== d)
                          : [...f.days, d],
                      })
                    }
                    className={cn(
                      'h-11 rounded-lg border text-sm font-semibold transition-colors',
                      on
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-card hover:bg-accent',
                    )}
                  >
                    {DAY_NAMES[d]}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['start', 'Mulai jam'],
                ['end', 'Selesai jam'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <SelectBox
                  label={label}
                  value={f[key]}
                  onChange={(value) => set({ [key]: value })}
                  options={[{ value: '', label: 'Sepanjang hari' }, ...TIMES]}
                />
              </Field>
            ))}
            {(
              [
                ['from', 'Mulai tanggal'],
                ['until', 'Sampai tanggal'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <DatePicker
                  label={label}
                  clearable
                  placeholder="Tanpa batas"
                  value={f[key]}
                  onChange={(value) => set({ [key]: value })}
                />
              </Field>
            ))}
          </div>
          {outlets.length > 1 && (
            <Field label="Outlet" note="Tanpa pilihan berarti semua outlet.">
              <ProductPicker
                label="Cari outlet"
                choices={outlets}
                value={f.outletIds}
                onChange={(outletIds) => set({ outletIds })}
              />
            </Field>
          )}
          <SwitchRow
            label="Aktif"
            note="Jadwal yang nonaktif tetap tersimpan."
            checked={f.isActive}
            onChange={(isActive) => set({ isActive })}
          />
          <Button
            type="submit"
            className="h-12 w-full text-base"
            disabled={busy}
          >
            {busy && <Loader2 className="animate-spin" />}Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
