import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/surface';
import { tellCustomer } from '@/data/customer-notice';
import { advanceOrder, cancelOrder, updateOrder } from '@/data/order-service';
import { useModuleAccess } from '@/data/features';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { isInProgress, SELF_ORDER } from '@/domain/kitchen';
import { paymentState, type PaymentEntry } from '@/domain/payment';
import {
  fromDb,
  useDbQuery,
  type Outlet,
  type PaymentMethod,
  type Transaction,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import ActiveOrderCard from './components/ActiveOrderCard';
import CancelOrderDialog from './components/CancelOrderDialog';
import PrintActionModal from './components/PrintActionModal';
import SaleDone from './components/SaleDone';
import PaymentDialog from './payment/PaymentDialog';

type Filter = 'semua' | 'bayar' | 'serah';
const dueOf = (b: Transaction) => b.total - (Number(b.adminFee) || 0);

export default function ActiveOrders() {
  const { canEdit } = usePermissions();
  const canManage = canEdit('activeOrders');
  const canOpenCashier = useModuleAccess()('cashier') && canEdit('cashier');
  const navigate = useNavigate();
  const outlets = useDbQuery<Outlet>('outlets');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const since = useMemo(() => startOfDay(new Date()), []);
  const { orders, loading } = useOrders({ since });
  const bills = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            o.status === 'belum lunas' ||
            (o.status === 'lunas' && isInProgress(o.kitchenStatus)),
        )
        .sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        ),
    [orders],
  );
  const items = useOrderItems(bills);
  const itemsOf = (b: Transaction) =>
    items.filter((i) => String(i.transactionId) === String(b.id));
  const outletOf = (b: Transaction) =>
    outlets.find((o) => String(o.id) === String(b.outletId));

  const [filter, setFilter] = useState<Filter>('semua');
  const [printing, setPrinting] = useState<Transaction | null>(null);
  const [cancelling, setCancelling] = useState<Transaction | null>(null);
  const [paying, setPaying] = useState<Transaction | null>(null);
  const [done, setDone] = useState<{
    transaction: Transaction;
    items: typeof items;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);

  const unpaid = bills.filter((b) => b.status === 'belum lunas');
  const toHand = bills.filter((b) => b.status === 'lunas');
  const shown =
    filter === 'bayar' ? unpaid : filter === 'serah' ? toHand : bills;
  const many = new Set(bills.map((b) => b.outletId)).size > 1;

  /** Uang yang sudah diterima langsung dicatat di pesanan, walau dialog ditutup sebelum lunas. */
  const keeping = useRef<Promise<unknown>>(Promise.resolve());
  const guarded = async (work: () => Promise<void>) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast.error((e as Error).message || 'Gagal menyimpan. Coba lagi.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const moveTo = (b: Transaction, stage: string) =>
    guarded(async () => {
      await advanceOrder(b.id!, stage);
      toast.success(
        stage === 'diproses'
          ? `Pesanan ${b.queueNumber ?? b.receiptNumber} diterima.`
          : `Pesanan ${b.queueNumber ?? b.receiptNumber} selesai.`,
      );
    });
  const keep = (b: Transaction, payments: PaymentEntry[]) => {
    const state = paymentState(dueOf(b), payments);
    if (state.settled) return;
    keeping.current = keeping.current
      .then(() =>
        updateOrder(b.id!, {
          payments,
          paymentAmount: state.paid,
          change: 0,
          paymentMethodId: payments.at(-1)?.methodId ?? null,
          adminFee: state.fee,
          taxAndService: (Number(b.taxAmount) || 0) + state.fee,
          total: state.total,
        }),
      )
      .catch((e) => toast.error((e as Error).message));
  };
  const pay = (b: Transaction, payments: PaymentEntry[], settled: boolean) =>
    guarded(async () => {
      await keeping.current;
      const state = paymentState(dueOf(b), payments);
      const now = new Date().toISOString();
      const rows = itemsOf(b);
      const saved = await updateOrder(b.id!, {
        payments,
        paymentAmount: state.paid,
        change: settled ? state.change : 0,
        paymentMethodId: payments.at(-1)?.methodId ?? null,
        adminFee: state.fee,
        taxAndService: (Number(b.taxAmount) || 0) + state.fee,
        total: state.total,
        ...(settled ? { status: 'lunas', closedAt: now } : {}),
        // Pesanan web yang dibayar di kasir baru dikerjakan setelah ada pembayaran.
        ...(b.kitchenStatus === 'pending' && payments.length
          ? { kitchenStatus: 'diproses', kitchenAt: now }
          : {}),
      });
      setPaying(null);
      if (settled && b.source === SELF_ORDER) tellCustomer(String(b.id), 'lunas');
      if (settled)
        setDone({ transaction: fromDb(saved) as Transaction, items: rows });
      else toast.success(`Sisa ${rp(state.remaining)} disimpan.`);
    });
  const cancel = async (b: Transaction, reason: string) =>
    guarded(async () => {
      await cancelOrder(b.id!, reason);
      toast.success(
        `Pesanan ${b.queueNumber ?? b.receiptNumber} dibatalkan. Stok dikembalikan.`,
      );
      setCancelling(null);
    });

  return (
    <div className="space-y-4 pb-10">
      {!canManage && (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          Akun ini hanya bisa melihat pesanan. Hak mengelola diatur admin di
          menu Akun.
        </p>
      )}
      <Segmented
        as="tab"
        label="Saring pesanan"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'semua', label: 'Semua', count: bills.length },
          { value: 'bayar', label: 'Belum dibayar', count: unpaid.length },
          { value: 'serah', label: 'Belum diserahkan', count: toHand.length },
        ]}
      />
      {loading ? (
        <div
          aria-label="Memuat pesanan"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          {[1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-56 animate-pulse rounded-2xl bg-muted"
            />
          ))}
        </div>
      ) : !shown.length ? (
        <EmptyState
          icon={ClipboardList}
          title={
            bills.length
              ? 'Tidak ada pesanan di bagian ini'
              : 'Semua pesanan sudah beres'
          }
          note={
            bills.length
              ? 'Lihat bagian lain di atas.'
              : 'Pesanan yang belum dibayar atau belum diserahkan muncul di sini.'
          }
        />
      ) : (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((bill) => (
            <ActiveOrderCard
              key={bill.id}
              order={bill}
              items={itemsOf(bill)}
              showOutlet={many}
              hasKitchen={outletOf(bill)?.kitchenEnabled === true}
              busy={busy}
              onPrint={() => setPrinting(bill)}
              onPay={canManage ? () => setPaying(bill) : undefined}
              onCancel={() => setCancelling(bill)}
              onMove={(stage) => void moveTo(bill, stage)}
              onEdit={
                canOpenCashier
                  ? () => {
                      localStorage.setItem(
                        'moora_active_outlet_id',
                        String(bill.outletId),
                      );
                      navigate('/admin/cashier', {
                        state: { billId: String(bill.id) },
                      });
                    }
                  : undefined
              }
            />
          ))}
        </ul>
      )}
      {printing && (
        <PrintActionModal
          transaction={printing}
          items={itemsOf(printing)}
          showKitchen={outletOf(printing)?.kitchenEnabled === true}
          onClose={() => setPrinting(null)}
        />
      )}
      {cancelling && (
        <CancelOrderDialog
          order={cancelling}
          onConfirm={(reason) => cancel(cancelling, reason)}
          onClose={() => setCancelling(null)}
        />
      )}
      {paying && (
        <PaymentDialog
          key={paying.id}
          due={dueOf(paying)}
          subtotal={paying.subtotal}
          initialPayments={(paying.payments ?? []) as PaymentEntry[]}
          busy={busy}
          outlet={outletOf(paying)}
          customerName={paying.customerName}
          methods={methods.filter(
            (m) =>
              (m as { isActive?: boolean }).isActive !== false &&
              (!m.outletId || String(m.outletId) === String(paying.outletId)),
          )}
          lines={itemsOf(paying).map((i, n) => ({
            key: String(n),
            name: i.productName,
            qty: i.quantity,
            total: i.subtotal,
          }))}
          onPayments={(payments) => keep(paying, payments)}
          onSettle={(payments) => pay(paying, payments, true)}
          onHold={(payments) => pay(paying, payments, false)}
          onClose={() => setPaying(null)}
        />
      )}
      {done && <SaleDone {...done} onClose={() => setDone(null)} />}
    </div>
  );
}
