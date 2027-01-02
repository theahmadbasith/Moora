import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Ban,
  Banknote,
  Clock,
  Loader2,
  Printer,
  ScanLine,
  Wallet,
} from 'lucide-react';
import { ReceiptRp } from '@/components/ui/rupiah-icons';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import RangePicker from '@/components/RangePicker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import {
  Card,
  EmptyState,
  StatCard,
  StatGrid,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import { useOutletFeatures } from '@/data/features';
import { cancelOrder } from '@/data/order-service';
import { askPin } from '@/features/auth/pin';
import { paymentNames } from '@/data/payment-methods';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { channelName } from '@/domain/channels';
import { jakartaDate } from '@/domain/dates';
import { inRange, presets, startOf, type Range } from '@/domain/report';
import {
  useDbQuery,
  type PaymentMethod,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { cn, formatReceiptTable } from '@/lib/utils';
import PrintActionModal from './components/PrintActionModal';

type Order = Transaction & { voidedBy?: string };
const STEP = 50;
const STATUS: Record<string, { label: string; tone: Tone }> = {
  lunas: { label: 'Lunas', tone: 'hijau' },
  'belum lunas': { label: 'Belum dibayar', tone: 'kuning' },
  batal: { label: 'Dibatalkan', tone: 'merah' },
};
const statusOf = (order: Order) =>
  STATUS[order.status] ?? STATUS['belum lunas'];
const Status = ({ order }: { order: Order }) => (
  <StatusPill tone={statusOf(order).tone}>{statusOf(order).label}</StatusPill>
);
const clock = (date: string | Date): string =>
  new Date(date).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
const dayTitle = (day: string): string =>
  new Date(`${day}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const place = (order: Order): string =>
  channelName(order.channel)
    ? [channelName(order.channel), order.channelRef].filter(Boolean).join(' ')
    : formatReceiptTable(order.tableNumber);

export default function TransactionHistory() {
  const [params] = useSearchParams();
  const [range, setRange] = useState<Range>(() => {
    const day = params.get('dari');
    return day && /^\d{4}-\d\d-\d\d$/.test(day)
      ? { from: day, to: day }
      : presets()[2].range;
  });
  const [status, setStatus] = useState('');
  const [text, setText] = useState(params.get('cari') ?? '');
  const [shown, setShown] = useState(STEP);
  const [camera, setCamera] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const since = useMemo(() => startOf(range.from), [range.from]);
  const { orders, loading } = useOrders({ since, archive: range });
  const inside = useMemo(
    () => (orders as Order[]).filter((o) => inRange(o.date, range)),
    [orders, range],
  );
  const items = useOrderItems(inside);
  const byOrder = useMemo(() => {
    const map = new Map<string, TransactionItemRecord[]>();
    for (const i of items) {
      const k = String(i.transactionId);
      map.set(k, [...(map.get(k) ?? []), i]);
    }
    return map;
  }, [items]);
  const itemsOf = (o: Order) => byOrder.get(String(o.id)) ?? [];

  const word = text.trim().toLowerCase();
  const list = inside.filter(
    (o) =>
      (!status || o.status === status) &&
      (!word ||
        [
          o.receiptNumber,
          o.queueNumber,
          o.customerName,
          o.cashierName,
          place(o),
          ...itemsOf(o).map((i) => i.productName),
        ].some((v) => v?.toLowerCase().includes(word))),
  );
  useEffect(() => setShown(STEP), [range, status, word]);
  const days = new Map<string, Order[]>();
  for (const o of list.slice(0, shown)) {
    const d = jakartaDate(o.date);
    days.set(d, [...(days.get(d) ?? []), o]);
  }
  const paid = list.filter((o) => o.status === 'lunas');
  const open = inside.find((o) => String(o.id) === openId);

  const sum = (rows: Order[]) =>
    rows.reduce((total, order) => total + order.total, 0);
  const waiting = list.filter((order) => order.status === 'belum lunas');
  const voided = list.filter((order) => order.status === 'batal');
  const count = (key: string) =>
    inside.filter((order) => !key || order.status === key).length;
  const choices = [
    { value: '', label: 'Semua', count: count('') },
    ...Object.entries(STATUS).map(([value, { label }]) => ({
      value,
      label,
      count: count(value),
    })),
  ];

  return (
    <div className="space-y-4 pb-10" aria-busy={loading}>
      <RangePicker value={range} onChange={setRange} />
      <div className="grid gap-2 lg:flex lg:items-center">
        <SearchField
          label="Cari transaksi"
          placeholder="Cari struk, nama, meja, atau menu"
          className="lg:flex-1"
          value={text}
          onChange={setText}
          end={
            <button
              type="button"
              aria-label="Pindai struk"
              className="grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10"
              onClick={() => setCamera(true)}
            >
              <ScanLine className="size-5" />
            </button>
          }
        />
        <Segmented
          label="Status"
          value={status}
          options={choices}
          onChange={setStatus}
        />
      </div>
      <StatGrid className="md:!grid-cols-4">
        <StatCard
          icon={Banknote}
          label="Penjualan lunas"
          value={rp(sum(paid))}
        />
        <StatCard
          icon={ReceiptRp}
          tone="hijau"
          label="Transaksi lunas"
          value={paid.length}
        />
        <StatCard
          icon={Clock}
          tone="kuning"
          label="Belum dibayar"
          value={rp(sum(waiting))}
          note={`${waiting.length} transaksi`}
        />
        <StatCard
          icon={Ban}
          tone="merah"
          label="Dibatalkan"
          value={rp(sum(voided))}
          note={`${voided.length} transaksi`}
        />
      </StatGrid>

      {!list.length && (
        <EmptyState
          icon={ReceiptRp}
          title={
            loading
              ? 'Memuat transaksi...'
              : inside.length
                ? 'Tidak ada transaksi yang cocok'
                : 'Belum ada transaksi'
          }
          note={
            loading
              ? undefined
              : inside.length
                ? 'Ubah kata pencarian atau pilihan status.'
                : 'Tidak ada transaksi di periode ini.'
          }
        />
      )}
      {[...days].map(([day, rows]) => (
        <section key={day}>
          <h2 className="flex items-baseline justify-between gap-3 px-1 pb-2 text-sm font-semibold">
            {dayTitle(day)}
            <span className="shrink-0 font-medium tabular-nums text-muted-foreground">
              {rp(sum(rows.filter((order) => order.status === 'lunas')))}
            </span>
          </h2>
          <Card className="overflow-hidden">
            <ul className="divide-y">
              {rows.map((order) => (
                <li key={String(order.id)}>
                  <button
                    type="button"
                    aria-label={`Lihat ${order.receiptNumber}`}
                    onClick={() => setOpenId(String(order.id))}
                    className="flex min-h-[4.5rem] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
                  >
                    <span className="w-11 shrink-0 self-start pt-0.5 text-sm tabular-nums text-muted-foreground">
                      {clock(order.date)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[15px] font-semibold">
                        {[order.queueNumber, order.customerName || place(order)]
                          .filter(Boolean)
                          .join(', ')}
                      </b>
                      <span className="block truncate text-sm text-muted-foreground">
                        {itemsOf(order)
                          .map((item) => `${item.quantity} ${item.productName}`)
                          .join(', ') || order.receiptNumber}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <b
                        className={cn(
                          'tabular-nums',
                          order.status === 'batal' &&
                            'text-muted-foreground line-through',
                        )}
                      >
                        {rp(order.total)}
                      </b>
                      <Status order={order} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
      {list.length > shown && (
        <Button
          variant="outline"
          className="h-12 w-full"
          onClick={() => setShown((current) => current + STEP)}
        >
          Tampilkan lagi ({list.length - shown})
        </Button>
      )}
      {open && (
        <Detail
          order={open}
          items={itemsOf(open)}
          onClose={() => setOpenId(null)}
        />
      )}
      <CodeScanner
        open={camera}
        onClose={() => setCamera(false)}
        onScan={setText}
      />
    </div>
  );
}

function Detail({
  order: o,
  items,
  onClose,
}: {
  order: Order;
  items: TransactionItemRecord[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { canEdit } = usePermissions();
  const canCancel = o.status !== 'batal' && !o.archived && canEdit('history');
  const { outlets } = useOutletFeatures();
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const [view, setView] = useState<'rincian' | 'cetak' | 'batal'>('rincian');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (!(await askPin('Batalkan transaksi'))) return;
    setBusy(true);
    try {
      await cancelOrder(o.id!, reason.trim());
      toast.success('Transaksi dibatalkan. Stok sudah dikembalikan.');
      setView('rincian');
    } catch (e) {
      toast.error((e as Error).message || 'Transaksi gagal dibatalkan.');
    } finally {
      setBusy(false);
    }
  };
  if (view === 'cetak')
    return (
      <PrintActionModal
        transaction={o}
        items={items}
        showKitchen={
          outlets.find((x) => String(x.id) === String(o.outletId))
            ?.kitchenEnabled
        }
        onClose={() => setView('rincian')}
      />
    );
  const row = (
    label: string,
    value: string | undefined | null,
    strong?: boolean,
  ) =>
    value && (
      <div
        className={cn(
          'flex justify-between gap-4',
          strong && 'text-lg font-semibold',
        )}
      >
        <dt className={cn(!strong && 'text-muted-foreground')}>{label}</dt>
        <dd className="text-right tabular-nums">{value}</dd>
      </div>
    );
  const money = (n?: number) => (n ? rp(n) : null);
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="flex flex-col sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2">
            {o.queueNumber ? `Pesanan ${o.queueNumber}` : 'Rincian transaksi'}
            <Status order={o} />
          </DialogTitle>
          <DialogDescription>{o.receiptNumber}</DialogDescription>
        </DialogHeader>
        {view === 'batal' ? (
          <div className="space-y-3">
            <p className="text-sm">
              Transaksi {rp(o.total)} akan dibatalkan. Stok kembali dan
              pembatalan tercatat di laporan. Uang yang sudah diterima perlu
              dikembalikan sendiri ke pelanggan.
            </p>
            <label className="block text-sm font-medium">
              Alasan
              <Textarea
                className="mt-1.5"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-12"
                disabled={busy}
                onClick={() => setView('rincian')}
              >
                Kembali
              </Button>
              <Button
                variant="destructive"
                className="h-12"
                disabled={busy || !reason.trim()}
                onClick={() => void cancel()}
              >
                {busy && <Loader2 className="animate-spin" />}Batalkan transaksi
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 text-sm">
              {o.status === 'batal' && (
                <p className="rounded-xl bg-rose-500/10 p-3 text-rose-800 dark:text-rose-200">
                  Dibatalkan{o.voidedBy && ` oleh ${o.voidedBy}`}
                  {o.voidReason && `: ${o.voidReason}`}
                </p>
              )}
              <dl className="space-y-1.5">
                {row(
                  'Waktu',
                  new Date(o.date).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }),
                )}
                {row('Outlet', o.outletName)}
                {row('Kasir', o.cashierName)}
                {row('Pelanggan', o.customerName)}
                {row('Asal', place(o))}
                {row('Catatan', o.remarks)}
              </dl>
              <ul className="divide-y border-y">
                {items.map((i, n) => (
                  <li key={n} className="flex gap-3 py-2.5">
                    <b className="w-7 shrink-0 tabular-nums">{i.quantity}x</b>
                    <span className="min-w-0 flex-1">
                      <b className="font-medium">{i.productName}</b>
                      {!!i.selectedVariants?.length && (
                        <span className="block text-muted-foreground">
                          {i.selectedVariants
                            .map((v) => v.optionName)
                            .join(', ')}
                        </span>
                      )}
                      {i.notes && <span className="block">{i.notes}</span>}
                    </span>
                    <span className="tabular-nums">{rp(i.subtotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1.5">
                {row('Subtotal', rp(o.subtotal))}
                {row(
                  'Diskon',
                  o.discountAmount ? `-${rp(o.discountAmount)}` : null,
                )}
                {row('Pajak', money(o.taxAmount))}
                {row('Biaya layanan', money(o.adminFee ?? o.taxAndService))}
                {row('Total', rp(o.total), true)}
                {o.status === 'lunas' && (
                  <>
                    {row(
                      'Dibayar dengan',
                      channelName(o.channel) ?? paymentNames(o, methods),
                    )}
                    {row('Diterima', money(o.paymentAmount))}
                    {row('Kembalian', money(o.change))}
                  </>
                )}
                {row('Komisi aplikasi', money(o.channelCommission))}
              </dl>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {o.status === 'belum lunas' && (
                <Button
                  className="col-span-2 h-12 text-base"
                  onClick={() => navigate('/admin/orders')}
                >
                  <Wallet />
                  Buka untuk dibayar
                </Button>
              )}
              <Button
                variant={o.status === 'belum lunas' ? 'outline' : 'default'}
                className={cn('h-12', !canCancel && 'col-span-2')}
                onClick={() => setView('cetak')}
              >
                <Printer />
                Struk dan cetak
              </Button>
              {canCancel && (
                <Button
                  variant="outline"
                  className="h-12 text-destructive"
                  onClick={() => setView('batal')}
                >
                  <Ban />
                  Batalkan
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
