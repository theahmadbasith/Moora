import { useMemo, useState } from 'react';
import { Copy, Eye, Pencil, Plus, Ticket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import { useOutletFeatures } from '@/data/features';
import { dbDelete, dbUpdate, useDbQuery, type Voucher } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import VoucherForm from './VoucherForm';
import VoucherTicket from './VoucherTicket';
import { voucherState } from './voucher-text';

const FILTERS = [
  'Semua',
  'Berlaku',
  'Terjadwal',
  'Berakhir',
  'Dimatikan',
] as const;
type Filter = (typeof FILTERS)[number];

export default function Vouchers() {
  const { canEdit } = usePermissions();
  const edit = canEdit('marketing');
  const { selfOrder } = useOutletFeatures();
  const vouchers = useDbQuery<Voucher>('vouchers');
  const [filter, setFilter] = useState<Filter>('Semua');
  const [text, setText] = useState('');
  const [form, setForm] = useState<Voucher | 'baru' | null>(null);
  const [remove, setRemove] = useState<Voucher | null>(null);

  const rows = useMemo(
    () =>
      vouchers.map((voucher) => ({ voucher, state: voucherState(voucher) })),
    [vouchers],
  );
  const count = (name: Filter) =>
    name === 'Semua'
      ? rows.length
      : rows.filter((row) => row.state.label === name).length;
  const word = text.trim().toLowerCase();
  const list = rows
    .filter(
      ({ voucher: v, state }) =>
        (filter === 'Semua' || state.label === filter) &&
        (!word ||
          `${v.code} ${v.title ?? ''} ${v.description ?? ''}`
            .toLowerCase()
            .includes(word)),
    )
    .sort((a, b) => a.voucher.code.localeCompare(b.voucher.code));

  const toggle = (v: Voucher, isActive: boolean) =>
    void dbUpdate('vouchers', v.id!, {
      isActive,
      updatedAt: new Date().toISOString(),
    }).then(
      () =>
        toast.success(
          isActive ? `${v.code} bisa dipakai lagi.` : `${v.code} dimatikan.`,
        ),
      (e) => {
        toast.error((e as Error).message || 'Voucher gagal diubah.');
      },
    );
  const copy = (code: string) =>
    void navigator.clipboard.writeText(code).then(
      () => toast.success(`Kode ${code} disalin.`),
      () => toast.error('Kode gagal disalin.'),
    );
  const create = edit && (
    <Button className="h-12" onClick={() => setForm('baru')}>
      <Plus />
      Buat voucher
    </Button>
  );

  return (
    <div className="space-y-4">
      {rows.length > 0 && (
        <div className="grid gap-2 md:flex md:items-center">
          <div className="flex min-w-0 gap-2 md:flex-1">
            <SearchField
              label="Cari voucher"
              placeholder="Cari voucher"
              className="flex-1"
              value={text}
              onChange={setText}
            />
            {create}
          </div>
          <Segmented
            label="Status voucher"
            value={filter}
            options={FILTERS.filter(
              (name) => name === 'Semua' || count(name),
            ).map((name) => ({ value: name, label: name, count: count(name) }))}
            onChange={setFilter}
          />
        </div>
      )}
      {!rows.length && (
        <EmptyState
          icon={Ticket}
          title="Belum ada voucher"
          note={`Buat kode potongan harga untuk kasir${selfOrder ? ' dan self order' : ''}, lengkap dengan foto dan masa berlakunya.`}
          action={create}
        />
      )}
      {rows.length > 0 && !list.length && (
        <EmptyState
          icon={Ticket}
          title="Voucher tidak ditemukan"
          note="Ubah kata pencarian atau pilihan status."
        />
      )}
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {list.map(({ voucher: v, state }) => (
          <li key={String(v.id)} className="min-w-0">
            <Card className="overflow-hidden p-2">
              <VoucherTicket
                voucher={v}
                className={
                  v.isActive && state.tone !== 'merah'
                    ? undefined
                    : 'opacity-60 grayscale-[0.6]'
                }
              />
              <div className="flex items-center gap-1 px-2 pt-2">
                <StatusPill tone={state.tone}>{state.label}</StatusPill>
                {selfOrder && v.showInCustomerApp && (
                  <StatusPill tone="tema">
                    <Eye className="size-3.5" />
                    Self order
                  </StatusPill>
                )}
                <span className="flex-1" />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-10"
                  aria-label={`Salin kode ${v.code}`}
                  onClick={() => copy(v.code)}
                >
                  <Copy />
                </Button>
                {edit && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      aria-label={`Ubah ${v.code}`}
                      onClick={() => setForm(v)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10 text-destructive hover:text-destructive"
                      aria-label={`Hapus ${v.code}`}
                      onClick={() => setRemove(v)}
                    >
                      <Trash2 />
                    </Button>
                    <Switch
                      aria-label={`${v.code} bisa dipakai`}
                      className="ml-1"
                      checked={v.isActive}
                      onCheckedChange={(on) => toggle(v, on)}
                    />
                  </>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {form && (
        <VoucherForm
          voucher={form === 'baru' ? null : form}
          codes={vouchers
            .filter((v) => form === 'baru' || v.id !== form.id)
            .map((v) => v.code)}
          selfOrder={selfOrder}
          onClose={() => setForm(null)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus voucher ${remove.code}?`}
          note="Kode ini tidak bisa dipakai lagi. Transaksi yang sudah memakainya tidak berubah."
          done="Voucher dihapus."
          onConfirm={() => dbDelete('vouchers', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}
