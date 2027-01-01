import { useEffect, useMemo, useRef } from 'react';
import { startOfDay } from 'date-fns';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { useModuleAccess, useOutletFeatures } from '@/data/features';
import { useOutletScope } from '@/data/scope';
import { useOrders } from '@/data/use-orders';
import { SELF_ORDER } from '@/domain/kitchen';
import type { Transaction } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { db } from '@/lib/firebase';
import { hapticVibrate } from '@/lib/native';
import { askPermission, notify } from '@/lib/notify';
import { formatReceiptTable } from '@/lib/utils';
import { addNotificationHistory, getNotificationSettings } from './notification-center';

function announce(title: string, body: string, url: string) {
  const { soundEnabled, vibrationEnabled } = getNotificationSettings();
  if (soundEnabled) void new Audio('/ding.mp3').play().catch(() => {});
  if (vibrationEnabled) void hapticVibrate(400);
  addNotificationHistory({ title, body, url });
  toast.info(title, { description: body, duration: 8000 });
  void notify(title, body);
}

const describe = (o: Transaction) => [o.customerName, formatReceiptTable(o.tableNumber), o.outletName].filter(Boolean).join(' · ');

/** Pelanggan sedang membayar online. Diumumkan setelah pembayarannya masuk. */
const isHeld = (o: Transaction) => o.paymentChannel === 'online' && o.status === 'belum lunas';

/** Memberi tahu pesanan web baru, pesanan baru di dapur, pesanan siap, dan panggilan pelayan. */
export default function OrderNotifier() {
  const { isOwner } = usePermissions();
  const canOpen = useModuleAccess();
  const scope = useOutletScope();
  const { kitchen } = useOutletFeatures();
  const since = useMemo(() => startOfDay(new Date()), []);
  const { orders, loading } = useOrders({ since });
  const seen = useRef<Map<string, string> | null>(null);
  const serves = canOpen('activeOrders') && !isOwner;
  const cooks = kitchen && canOpen('kitchen') && !serves;

  useEffect(() => { if (serves || cooks) void askPermission(); }, [serves, cooks]);
  // Pindah outlet: pesanan yang sudah ada di outlet baru bukan pesanan baru.
  useEffect(() => { seen.current = null; }, [scope]);

  useEffect(() => {
    if (loading) return;
    const next = new Map(orders.map(o => [String(o.id), String(isHeld(o) ? 'menunggu-bayar' : o.kitchenStatus ?? '')]));
    const before = seen.current;
    seen.current = next;
    if (!before || (!serves && !cooks)) return;
    for (const o of orders) {
      if (o.status === 'batal') continue;
      const id = String(o.id);
      const old = before.get(id);
      const stage = next.get(id);
      if (serves && o.source === SELF_ORDER && !isHeld(o) && (old === undefined || old === 'menunggu-bayar')) announce(`Pesanan web ${o.receiptNumber}`, `${describe(o)} · ${o.status === 'lunas' ? 'sudah dibayar' : 'bayar di kasir'}`, '/admin/orders');
      else if (serves && old !== undefined && old !== 'siap' && stage === 'siap') announce(`Pesanan ${o.receiptNumber} siap`, describe(o), '/admin/orders');
      if (cooks && old !== 'diproses' && stage === 'diproses') announce(`Pesanan baru ${o.receiptNumber}`, describe(o), '/admin/kitchen');
    }
  }, [orders, loading, serves, cooks]);

  useEffect(() => {
    if (!serves) return;
    const opened = new Date().toISOString();
    const calls = collection(db, 'waiter_calls');
    return onSnapshot(scope ? query(calls, where('outlet_id', '==', scope)) : calls, snap => {
      for (const change of snap.docChanges()) {
        const call = change.doc.data();
        if (change.type !== 'removed' && call.created_at > opened) announce('Panggilan pelayan', `${formatReceiptTable(call.table)} membutuhkan bantuan`, '/admin/orders');
      }
    }, e => console.error('[pelayan]', e.message));
  }, [serves, scope]);

  return null;
}
