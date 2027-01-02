import { useState } from 'react';
import {
  Armchair,
  Bike,
  ChevronDown,
  Minus,
  Plus,
  ShoppingBag,
  StickyNote,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { SelectBox } from '@/components/ui/select-box';
import { lineDiscount, lineTotal } from '@/domain/cart';
import {
  activeChannels,
  channelName,
  CHANNELS,
  type ChannelId,
} from '@/domain/channels';
import { DINE_IN } from '@/domain/service-mode';
import { parseTable, tableLabel, TAKEAWAY } from '@/domain/tables';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useCashier, type Line } from './use-cashier';
import DiscountDialog from './DiscountDialog';

type Kind = 'bawa' | 'sini' | 'online';

export default function CartPanel({
  onEdit,
  onPay,
  onHold,
  onClose,
  className,
}: {
  onEdit: (line: Line) => void;
  onPay: () => void;
  onHold: () => void;
  /** Diisi saat keranjang tampil sebagai lembar di ponsel. */
  onClose?: () => void;
  className?: string;
}) {
  const {
    draft,
    patch,
    totals,
    count,
    mode,
    outlet,
    tables,
    bills,
    taxRate,
    prices,
    store,
    step,
    clear,
    busy,
    canSell,
  } = useCashier();
  const [discount, setDiscount] = useState(false);
  const [contact, setContact] = useState(false);
  const channels = activeChannels(outlet?.channels);
  const kind: Kind = draft.channel
    ? 'online'
    : draft.table === TAKEAWAY
      ? 'bawa'
      : 'sini';
  const editing = bills.find((b) => String(b.id) === draft.editingId);
  const busyTables = new Set(
    bills
      .filter((b) => String(b.id) !== draft.editingId)
      .map((b) => b.tableNumber),
  );
  const kinds: { id: Kind; label: string; icon: typeof Bike; show: boolean }[] =
    [
      { id: 'bawa', label: 'Bawa pulang', icon: ShoppingBag, show: true },
      {
        id: 'sini',
        label: 'Makan di sini',
        icon: Armchair,
        show: mode !== 'kasir' || kind === 'sini',
      },
      {
        id: 'online',
        label: 'Ojek online',
        icon: Bike,
        show: channels.length > 0 || kind === 'online',
      },
    ];
  const options = kinds.filter((k) => k.show);
  const choose = (id: Kind) => {
    if (id === 'bawa')
      patch({ table: TAKEAWAY, channel: null, channelRef: '' });
    if (id === 'sini')
      patch({
        table: mode === 'meja' ? '' : DINE_IN,
        channel: null,
        channelRef: '',
      });
    if (id === 'online')
      patch({ table: TAKEAWAY, channel: draft.channel ?? channels[0] });
  };
  const showPhone = kind !== 'online' && (contact || !!draft.whatsapp);
  const paid = draft.payments.reduce((n, p) => n + p.amount, 0);

  return (
    <section
      aria-label="Keranjang"
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card',
        className,
      )}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <h2 className="min-w-0 flex-1 truncate font-semibold">
          {editing
            ? `Ubah ${editing.queueNumber ?? editing.receiptNumber}`
            : 'Pesanan'}
          {count > 0 && (
            <span className="ml-2 font-normal text-muted-foreground">
              {count} item
            </span>
          )}
        </h2>
        {draft.lines.length > 0 && (
          <Button
            variant="ghost"
            className="h-10 px-3 text-destructive hover:text-destructive"
            onClick={clear}
          >
            <Trash2 />
            {editing ? 'Batal ubah' : 'Kosongkan'}
          </Button>
        )}
        {onClose && (
          <button
            type="button"
            aria-label="Tutup keranjang"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <ChevronDown className="size-5" />
          </button>
        )}
      </header>

      <div className="shrink-0 space-y-2 border-b p-3">
        {options.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Jenis pesanan"
            className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1"
          >
            {options.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={kind === id}
                onClick={() => choose(id)}
                className={cn(
                  'flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1 text-[13px] font-medium',
                  kind === id
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted-foreground',
                )}
              >
                <Icon className="size-4 shrink-0 max-[420px]:hidden" />
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          {kind === 'sini' && mode === 'meja' && (
            <SelectBox
              label="Nomor meja"
              placeholder={tables.length ? 'Pilih meja' : 'Meja belum diatur'}
              className={cn('h-11 flex-1', !draft.table && 'border-amber-500')}
              disabled={!tables.length}
              value={draft.table}
              onChange={(table) => patch({ table })}
              options={tables.map((table) => ({
                value: table,
                label: `${tableLabel(table)}, ${parseTable(table).area}`,
                hint: busyTables.has(table) ? 'Terisi' : undefined,
              }))}
            />
          )}
          {kind === 'online' && (
            <SelectBox
              label="Aplikasi"
              className="h-11 flex-1"
              value={draft.channel ?? ''}
              onChange={(id) => patch({ channel: id as ChannelId })}
              options={(Object.keys(CHANNELS) as ChannelId[])
                .filter((id) => channels.includes(id) || id === draft.channel)
                .map((id) => ({ value: id, label: CHANNELS[id].name }))}
            />
          )}
          {kind === 'online' ? (
            <Input
              aria-label={`Nomor pesanan ${channelName(draft.channel)}`}
              placeholder="No. pesanan"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={40}
              value={draft.channelRef}
              onChange={(e) =>
                patch({ channelRef: e.target.value.toUpperCase() })
              }
              className="h-11 flex-1"
            />
          ) : (
            <div className="relative flex-1">
              <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Nama pelanggan"
                placeholder="Nama pelanggan"
                autoComplete="off"
                maxLength={60}
                value={draft.customer}
                onChange={(e) => patch({ customer: e.target.value })}
                className="h-11 pl-9"
              />
            </div>
          )}
          {kind !== 'online' && !showPhone && (
            <Button
              variant="outline"
              className="size-11 shrink-0 p-0"
              aria-label="Isi nomor WhatsApp pelanggan"
              onClick={() => setContact(true)}
            >
              <WhatsAppIcon />
            </Button>
          )}
        </div>
        {showPhone && (
          <div className="relative">
            <WhatsAppIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Nomor WhatsApp pelanggan"
              placeholder="Nomor WhatsApp, contoh 0812..."
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              value={draft.whatsapp}
              onChange={(e) => patch({ whatsapp: e.target.value })}
              onBlur={() => setContact(false)}
              className="h-11 pl-9"
            />
          </div>
        )}
      </div>

      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {draft.lines.length === 0 && (
          <li className="grid h-full min-h-32 place-items-center px-8 text-center text-sm leading-relaxed text-muted-foreground">
            Ketuk menu atau pindai barcode untuk mulai.
          </li>
        )}
        {draft.lines.map((l) => (
          <li
            key={l.key}
            className="flex items-center gap-2 py-2.5 pl-4 pr-2.5"
          >
            <button
              type="button"
              onClick={() => onEdit(l)}
              className="min-w-0 flex-1 text-left"
              aria-label={`Ubah ${l.product.name}`}
            >
              <span className="block text-sm font-semibold leading-snug">
                {l.product.name}
              </span>
              {l.variants.length > 0 && (
                <span className="block text-xs text-muted-foreground">
                  {l.variants.map((v) => v.optionName).join(', ')}
                </span>
              )}
              {l.notes && (
                <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                  <StickyNote className="size-3 shrink-0" />
                  {l.notes}
                </span>
              )}
              <span className="mt-0.5 block text-sm font-semibold tabular-nums text-primary">
                {rp(lineTotal(l, prices))}
                {l.discountType && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    hemat {rp(lineDiscount(l, prices))}
                  </span>
                )}
              </span>
            </button>
            <div className="flex shrink-0 items-center rounded-lg border">
              <button
                type="button"
                aria-label={
                  l.qty === 1
                    ? `Hapus ${l.product.name}`
                    : `Kurangi ${l.product.name}`
                }
                onClick={() => step(l, -1)}
                className="grid h-11 w-10 place-items-center text-muted-foreground active:bg-accent"
              >
                {l.qty === 1 ? (
                  <Trash2 className="size-4" />
                ) : (
                  <Minus className="size-4" />
                )}
              </button>
              <span className="w-7 text-center text-sm font-bold tabular-nums">
                {l.qty}
              </span>
              <button
                type="button"
                aria-label={`Tambah ${l.product.name}`}
                onClick={() => step(l, 1)}
                className="grid h-11 w-10 place-items-center text-primary active:bg-accent"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <footer className="shrink-0 space-y-3 border-t p-3">
        {draft.lines.length > 0 && (
          <dl className="space-y-1 px-1 text-sm">
            {(totals.discount > 0 || totals.tax > 0) && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{rp(totals.subtotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>
                <button
                  type="button"
                  onClick={() => setDiscount(true)}
                  className="-my-1.5 flex min-h-9 items-center gap-1.5 font-medium text-primary"
                >
                  <Tag className="size-4" />
                  {totals.discount > 0
                    ? `Potongan${draft.voucherCode ? ` ${draft.voucherCode}` : ''}`
                    : 'Tambah potongan'}
                </button>
              </dt>
              {totals.discount > 0 && (
                <dd className="tabular-nums">-{rp(totals.discount)}</dd>
              )}
            </div>
            {totals.tax > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {store?.taxName || 'PPN'} {taxRate}%
                </dt>
                <dd className="tabular-nums">{rp(totals.tax)}</dd>
              </div>
            )}
            {paid > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Sudah dibayar</dt>
                <dd className="tabular-nums">-{rp(paid)}</dd>
              </div>
            )}
          </dl>
        )}
        <div className="flex gap-2">
          {!draft.channel && (
            <Button
              variant="outline"
              className="h-14 px-4"
              disabled={!draft.lines.length || busy || !canSell}
              onClick={onHold}
            >
              Simpan
            </Button>
          )}
          <Button
            className="h-14 min-w-0 flex-1 justify-between px-5 text-base"
            disabled={!draft.lines.length || busy || !canSell}
            onClick={onPay}
          >
            <span>
              {draft.channel ? `Simpan ${channelName(draft.channel)}` : 'Bayar'}
            </span>
            <span className="text-lg font-bold tabular-nums">
              {rp(Math.max(0, totals.total - paid))}
            </span>
          </Button>
        </div>
      </footer>
      {discount && <DiscountDialog onClose={() => setDiscount(false)} />}
    </section>
  );
}
