import { useState } from 'react';
import { CalendarClock, Pencil, Plus, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { DAY_NAMES, ruleRuns, type PriceRule } from '@/domain/price-rule';
import {
  dbDelete,
  useDbQuery,
  type Category,
  type Outlet,
  type Product,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import PriceRuleForm from './PriceRuleForm';

const day = (iso: string) =>
  new Date(`${iso}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const ruleValue = (rule: PriceRule): string =>
  rule.type === 'percentage'
    ? `Potongan ${rule.value}%`
    : rule.type === 'nominal'
      ? `Potongan ${rp(rule.value)}`
      : `Harga ${rp(rule.value)}`;

const ruleTime = (rule: PriceRule): string =>
  [
    rule.days.length && rule.days.length < 7
      ? [...rule.days]
          .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
          .map((d) => DAY_NAMES[d])
          .join(', ')
      : 'Setiap hari',
    rule.start ? `${rule.start} sampai ${rule.end}` : 'sepanjang hari',
  ].join(', ');

const ruleDates = (rule: PriceRule): string =>
  rule.from && rule.until
    ? `${day(rule.from)} sampai ${day(rule.until)}`
    : rule.from
      ? `Mulai ${day(rule.from)}`
      : rule.until
        ? `Sampai ${day(rule.until)}`
        : '';

export default function PriceRules() {
  const edit = usePermissions().canEdit('marketing');
  const rules = useDbQuery<PriceRule>('priceRules');
  const products = useDbQuery<Product>('products');
  const categories = useDbQuery<Category>('categories');
  const outlets = useDbQuery<Outlet>('outlets');
  const [form, setForm] = useState<PriceRule | 'baru' | null>(null);
  const [remove, setRemove] = useState<PriceRule | null>(null);
  const now = new Date();

  const target = (rule: PriceRule) => {
    if (rule.scope === 'all') return 'Semua produk';
    const source: { id?: string | number; name: string }[] =
      rule.scope === 'product' ? products : categories;
    const names = source
      .filter((row) => rule.targetIds.includes(String(row.id)))
      .map((row) => row.name);
    return names.length > 3
      ? `${names.slice(0, 3).join(', ')}, dan ${names.length - 3} lainnya`
      : names.join(', ') || 'Produknya sudah dihapus';
  };
  const places = (rule: PriceRule) =>
    rule.outletIds.length
      ? outlets
          .filter((o) => rule.outletIds.includes(String(o.id)))
          .map((o) => o.name)
          .join(', ')
      : 'Semua outlet';

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Harga berganti sendiri sesuai jamnya di layar kasir
          {outlets.some((o) => o.selfOrderEnabled) && ' dan menu self order'}.
          Pesanan ojek online tetap memakai harganya sendiri.
        </p>
        {edit && (
          <Button
            className="h-12 max-sm:w-full"
            onClick={() => setForm('baru')}
          >
            <Plus />
            Buat harga terjadwal
          </Button>
        )}
      </div>
      {!rules.length ? (
        <EmptyState
          icon={CalendarClock}
          title="Belum ada harga terjadwal"
          note="Misalnya potongan 20% tiap Senin sampai Jumat pukul 14:00 sampai 16:00."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[...rules]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((rule) => {
              const runs = ruleRuns(rule, now);
              return (
                <Card key={rule.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold">{rule.name}</h2>
                      <p className="text-lg font-bold tabular-nums text-primary">
                        {ruleValue(rule)}
                      </p>
                    </div>
                    <StatusPill
                      tone={
                        !rule.isActive ? 'netral' : runs ? 'hijau' : 'kuning'
                      }
                    >
                      {!rule.isActive
                        ? 'Nonaktif'
                        : runs
                          ? 'Sedang berlaku'
                          : 'Menunggu jadwal'}
                    </StatusPill>
                  </div>
                  <dl className="flex-1 space-y-1 text-sm text-muted-foreground">
                    <dd>{ruleTime(rule)}</dd>
                    {ruleDates(rule) && <dd>{ruleDates(rule)}</dd>}
                    <dd className="text-foreground">{target(rule)}</dd>
                    <dd>{places(rule)}</dd>
                  </dl>
                  {edit && (
                    <div className="flex gap-2 border-t pt-3">
                      <Button
                        variant="outline"
                        className="h-11 flex-1"
                        onClick={() => setForm(rule)}
                      >
                        <Pencil />
                        Ubah
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-11 text-destructive hover:text-destructive"
                        aria-label={`Hapus ${rule.name}`}
                        onClick={() => setRemove(rule)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
        </div>
      )}
      {form && (
        <PriceRuleForm
          rule={form === 'baru' ? null : form}
          products={products}
          categories={categories}
          outlets={outlets}
          onClose={() => setForm(null)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.name}?`}
          note="Harga menu kembali seperti biasa. Transaksi yang sudah tersimpan tidak berubah."
          done="Harga terjadwal dihapus."
          onConfirm={() => dbDelete('priceRules', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}
