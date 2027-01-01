import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { Check, ChefHat, ClipboardList, Pencil, Printer, StickyNote, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { advanceOrder, cancelOrder, updateOrder } from '@/data/order-service';
import { useModuleAccess } from '@/data/features';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { channelName } from '@/domain/channels';
import { phoneKey } from '@/domain/customers';
import { isInProgress, SELF_ORDER, stageLabel } from '@/domain/kitchen';
import { paymentState, type PaymentEntry } from '@/domain/payment';
import { parseTable, tableLabel, TAKEAWAY } from '@/domain/tables';
import { fromDb, useDbQuery, type Outlet, type PaymentMethod, type Transaction } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { openExternal } from '@/lib/native';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import CancelOrderDialog from './components/CancelOrderDialog';
import PrintActionModal from './components/PrintActionModal';
import SaleDone from './components/SaleDone';
import PaymentDialog from './payment/PaymentDialog';

type Filter = 'semua' | 'bayar' | 'serah';
const dueOf = (b: Transaction) => b.total - (Number(b.adminFee) || 0);
const placeOf = (b: Transaction) => channelName(b.channel) ?? (!b.tableNumber || b.tableNumber === TAKEAWAY ? TAKEAWAY : `${tableLabel(b.tableNumber)}${b.tableNumber.includes(' - ') ? `, ${parseTable(b.tableNumber).area}` : ''}`);

/** Membuka WhatsApp dengan pesan yang sudah terisi. Kasir yang menekan kirim. */
function tell(b: Transaction) {
  const ready = b.kitchenStatus === 'siap';
  const text = `Halo ${b.customerName ?? 'Kak'}, pesanan nomor ${b.queueNumber ?? b.receiptNumber} di ${b.outletName ?? 'outlet kami'} ${ready ? 'sudah siap' : 'sedang kami siapkan'}. Terima kasih.`;
  void openExternal(`https://wa.me/${phoneKey(b.whatsapp)}?text=${encodeURIComponent(text)}`);
}

export default function ActiveOrders() {
  const { canEdit } = usePermissions();
  const canManage = canEdit('activeOrders');
  const canOpenCashier = useModuleAccess()('cashier') && canEdit('cashier');
  const navigate = useNavigate();
  const outlets = useDbQuery<Outlet>('outlets');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const since = useMemo(() => startOfDay(new Date()), []);
  const { orders, loading } = useOrders({ since });
  const bills = useMemo(() => orders
    .filter(o => o.status === 'belum lunas' || (o.status === 'lunas' && isInProgress(o.kitchenStatus)))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()), [orders]);
  const items = useOrderItems(bills);
  const itemsOf = (b: Transaction) => items.filter(i => String(i.transactionId) === String(b.id));
  const outletOf = (b: Transaction) => outlets.find(o => String(o.id) === String(b.outletId));

  const [filter, setFilter] = useState<Filter>('semua');
  const [printing, setPrinting] = useState<Transaction | null>(null);
  const [cancelling, setCancelling] = useState<Transaction | null>(null);
  const [paying, setPaying] = useState<Transaction | null>(null);
  const [done, setDone] = useState<{ transaction: Transaction; items: typeof items } | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(timer); }, []);

  const unpaid = bills.filter(b => b.status === 'belum lunas');
  const toHand = bills.filter(b => b.status === 'lunas');
  const shown = filter === 'bayar' ? unpaid : filter === 'serah' ? toHand : bills;
  const many = new Set(bills.map(b => b.outletId)).size > 1;

  /** Uang yang sudah diterima langsung dicatat di pesanan, walau dialog ditutup sebelum lunas. */
  const keeping = useRef<Promise<unknown>>(Promise.resolve());
  const guarded = async (work: () => Promise<void>) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try { await work(); } catch (e) { toast.error((e as Error).message || 'Gagal menyimpan. Coba lagi.'); } finally { saving.current = false; setBusy(false); }
  };
  const moveTo = (b: Transaction, stage: string) => guarded(async () => {
    await advanceOrder(b.id!, stage);
    toast.success(stage === 'diproses' ? `Pesanan ${b.queueNumber ?? b.receiptNumber} diterima.` : `Pesanan ${b.queueNumber ?? b.receiptNumber} selesai.`);
  });
  const keep = (b: Transaction, payments: PaymentEntry[]) => {
    const state = paymentState(dueOf(b), payments);
    if (state.settled) return;
    keeping.current = keeping.current.then(() => updateOrder(b.id!, {
      payments, paymentAmount: state.paid, change: 0, paymentMethodId: payments.at(-1)?.methodId ?? null, adminFee: state.fee, taxAndService: (Number(b.taxAmount) || 0) + state.fee, total: state.total,
    })).catch(e => toast.error((e as Error).message));
  };
  const pay = (b: Transaction, payments: PaymentEntry[], settled: boolean) => guarded(async () => {
    await keeping.current;
    const state = paymentState(dueOf(b), payments);
    const now = new Date().toISOString();
    const rows = itemsOf(b);
    const saved = await updateOrder(b.id!, {
      payments, paymentAmount: state.paid, change: settled ? state.change : 0, paymentMethodId: payments.at(-1)?.methodId ?? null,
      adminFee: state.fee, taxAndService: (Number(b.taxAmount) || 0) + state.fee, total: state.total,
      ...(settled ? { status: 'lunas', closedAt: now } : {}),
      // Pesanan web yang dibayar di kasir baru dikerjakan setelah ada pembayaran.
      ...(b.kitchenStatus === 'pending' && payments.length ? { kitchenStatus: 'diproses', kitchenAt: now } : {}),
    });
    setPaying(null);
    if (settled) setDone({ transaction: fromDb(saved) as Transaction, items: rows });
    else toast.success(`Sisa ${rp(state.remaining)} disimpan.`);
  });
  const cancel = async (b: Transaction, reason: string) => guarded(async () => {
    await cancelOrder(b.id!, reason);
    toast.success(`Pesanan ${b.queueNumber ?? b.receiptNumber} dibatalkan. Stok dikembalikan.`);
    setCancelling(null);
  });

  return (
    <div className="space-y-4 pb-24">
      {!canManage && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Akun ini hanya bisa melihat pesanan. Hak mengelola diatur admin di menu Akun.</p>}
      <div role="tablist" aria-label="Saring pesanan" className="scrollbar-hide flex gap-2 overflow-x-auto">
        {([['semua', 'Semua', bills.length], ['bayar', 'Belum dibayar', unpaid.length], ['serah', 'Belum diserahkan', toHand.length]] as [Filter, string, number][]).map(([id, label, n]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={cn('flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium', filter === id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}>{label}<span className="tabular-nums opacity-80">{n}</span></button>
        ))}
      </div>
      {loading ? <div aria-label="Memuat pesanan" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map(i => <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted" />)}</div> : !shown.length ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed py-20 text-center"><ClipboardList className="size-10 text-muted-foreground" /><p className="text-sm text-muted-foreground">{bills.length ? 'Tidak ada pesanan di bagian ini.' : 'Semua pesanan sudah dibayar dan diserahkan.'}</p></div>
      ) : (
        <ul className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(b => {
            const minutes = Math.max(0, Math.floor((Date.now() - new Date(b.date).getTime()) / 60_000));
            const waiting = outletOf(b)?.kitchenEnabled === true && b.kitchenStatus !== 'siap';
            const paid = b.status === 'lunas' ? b.total : Number(b.paymentAmount) || 0;
            return (
              <li key={b.id} className="flex flex-col rounded-2xl border bg-card">
                <div className="flex items-start gap-3 p-4 pb-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2"><b className="text-2xl leading-none tabular-nums">{b.queueNumber ?? b.receiptNumber}</b><span className="truncate text-sm font-medium">{b.customerName}</span></p>
                    <p className="mt-1.5 text-sm text-muted-foreground">{placeOf(b)}{b.channelRef && ` ${b.channelRef}`}{many && `. ${b.outletName}`}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge variant={b.status === 'lunas' ? 'secondary' : 'outline'}>{b.status === 'lunas' ? 'Lunas' : paid > 0 ? 'Dibayar sebagian' : 'Belum dibayar'}</Badge>
                      {b.source === SELF_ORDER && <Badge variant="outline">Self order</Badge>}
                      {stageLabel(b.kitchenStatus) && <Badge variant="outline">{stageLabel(b.kitchenStatus)}</Badge>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className={cn('text-sm tabular-nums', minutes >= 20 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-muted-foreground')}>{minutes < 60 ? `${minutes} menit` : `${Math.floor(minutes / 60)} jam`}</span>
                    <div className="-mr-2 flex">{b.whatsapp && <Button variant="ghost" className="h-11 w-11 p-0" aria-label={`Kabari ${b.customerName ?? b.receiptNumber} lewat WhatsApp`} onClick={() => tell(b)}><WhatsAppIcon className="!size-5" /></Button>}
                    <Button variant="ghost" className="h-11 w-11 p-0" aria-label={`Cetak ${b.queueNumber ?? b.receiptNumber}`} onClick={() => setPrinting(b)}><Printer className="!size-5" /></Button></div>
                  </div>
                </div>
                <ul className="flex-1 space-y-1 border-y px-4 py-3 text-sm">
                  {itemsOf(b).map((i, n) => <li key={n} className="flex gap-2"><b className="w-6 shrink-0 tabular-nums">{i.quantity}</b><span className="min-w-0">{i.productName}{!!i.selectedVariants?.length && <span className="text-muted-foreground"> {i.selectedVariants.map(v => v.optionName).join(', ')}</span>}{i.notes && <span className="block text-amber-700 dark:text-amber-400">{i.notes}</span>}</span></li>)}
                  {b.remarks && <li className="flex gap-2 pt-1 text-amber-700 dark:text-amber-400"><StickyNote className="mt-0.5 size-4 shrink-0" />{b.remarks}</li>}
                </ul>
                <div className="space-y-3 p-4">
                  <p className="flex items-baseline justify-between text-sm text-muted-foreground">{b.status !== 'lunas' && paid > 0 ? `Sisa dari ${rp(b.total)}` : 'Total'}<b className="text-lg tabular-nums text-foreground">{rp(b.status === 'lunas' ? b.total : b.total - paid)}</b></p>
                  {canManage && (b.status === 'lunas' ? (
                    <Button className="h-12 w-full" variant={waiting ? 'outline' : 'default'} disabled={waiting || busy} onClick={() => void moveTo(b, 'diantarkan')}>{waiting ? <><ChefHat />Menunggu dapur</> : <><Check />Sudah diserahkan</>}</Button>
                  ) : (
                    <div className="flex gap-2">
                      <Button variant="outline" className="h-12 w-12 shrink-0 p-0 text-destructive" aria-label={`Batalkan ${b.queueNumber ?? b.receiptNumber}`} disabled={busy} onClick={() => setCancelling(b)}><Trash2 className="!size-5" /></Button>
                      {canOpenCashier && !paid && <Button variant="outline" className="h-12 w-12 shrink-0 p-0" aria-label={`Ubah ${b.queueNumber ?? b.receiptNumber}`} onClick={() => { localStorage.setItem('moora_active_outlet_id', String(b.outletId)); navigate('/admin/cashier', { state: { billId: String(b.id) } }); }}><Pencil className="!size-5" /></Button>}
                      {b.kitchenStatus === 'pending' && <Button variant="outline" className="h-12 px-3" disabled={busy} onClick={() => void moveTo(b, 'diproses')}>Terima</Button>}
                      <Button className="h-12 flex-1 text-base" disabled={busy} onClick={() => setPaying(b)}>Bayar</Button>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {printing && <PrintActionModal transaction={printing} items={itemsOf(printing)} showKitchen={outletOf(printing)?.kitchenEnabled === true} onClose={() => setPrinting(null)} />}
      {cancelling && <CancelOrderDialog order={cancelling} onConfirm={reason => cancel(cancelling, reason)} onClose={() => setCancelling(null)} />}
      {paying && (
        <PaymentDialog
          key={paying.id} due={dueOf(paying)} subtotal={paying.subtotal} initialPayments={(paying.payments ?? []) as PaymentEntry[]} busy={busy} outlet={outletOf(paying)} customerName={paying.customerName}
          methods={methods.filter(m => (m as { isActive?: boolean }).isActive !== false && (!m.outletId || String(m.outletId) === String(paying.outletId)))}
          lines={itemsOf(paying).map((i, n) => ({ key: String(n), name: i.productName, qty: i.quantity, total: i.subtotal }))}
          onPayments={payments => keep(paying, payments)} onSettle={payments => pay(paying, payments, true)} onHold={payments => pay(paying, payments, false)} onClose={() => setPaying(null)}
        />
      )}
      {done && <SaleDone {...done} onClose={() => setDone(null)} />}
    </div>
  );
}
