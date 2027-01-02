import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useModuleAccess, useOutletFeatures } from '@/data/features';
import { useOutletScope } from '@/data/scope';
import { useOrders } from '@/data/use-orders';
import { SELF_ORDER } from '@/domain/kitchen';
import type { Transaction } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { db } from '@/lib/firebase';
import { callNative, hasNativeBridge } from '@/lib/native-bridge';
import { askPermission } from '@/lib/notify';
import { registerDevice } from '@/lib/push';
import { isUpdateLink, startUpdate } from '@/lib/updates';
import { formatReceiptTable } from '@/lib/utils';
import { announce } from './announce';

const describe = (order: Transaction): string =>
  [order.customerName, formatReceiptTable(order.tableNumber), order.outletName]
    .filter(Boolean)
    .join(' · ');
/** Pelanggan sedang membayar online. Diumumkan setelah pembayarannya masuk. */
const isHeld = (order: Transaction): boolean =>
  order.paymentChannel === 'online' && order.status === 'belum lunas';

interface NativeHooks {
  __mooraOpen?: (url: string) => void;
  __mooraPush?: () => void;
}

/** Notifikasi yang ditekan membuka halamannya, termasuk saat aplikasi baru dijalankan dari notifikasi. */
function useNotificationLinks() {
  const navigate = useNavigate();
  const go = useRef(navigate);
  go.current = navigate;
  useEffect(() => {
    const open = (url: unknown) => {
      if (isUpdateLink(url)) return void startUpdate();
      // Hanya jalur di dalam aplikasi; alamat lain dari luar diabaikan.
      if (typeof url === 'string' && /^\/admin(\/|\?|$)/.test(url))
        go.current(url);
    };
    const hooks = window as unknown as NativeHooks;
    hooks.__mooraOpen = open;
    hooks.__mooraPush = () => void registerDevice();
    if (hasNativeBridge())
      void callNative<string | null>('notify.url').then(open, () => undefined);
    const onMessage = (event: MessageEvent) =>
      open((event.data as { mooraUrl?: string } | null)?.mooraUrl);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      delete hooks.__mooraOpen;
      delete hooks.__mooraPush;
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, []);
  return (url: string) => go.current(url);
}

/** Memberi tahu pesanan web baru, pesanan baru di dapur, pesanan siap, dan panggilan pelayan. */
export default function OrderNotifier() {
  const open = useNotificationLinks();
  const openRef = useRef(open);
  openRef.current = open;
  const { isOwner } = usePermissions();
  const canOpen = useModuleAccess();
  const scope = useOutletScope();
  const { kitchen, selfOrder } = useOutletFeatures();
  const since = useMemo(() => startOfDay(new Date()), []);
  const { orders, loading } = useOrders({ since });
  const seen = useRef<Map<string, string> | null>(null);
  const serves = canOpen('activeOrders') && !isOwner;
  const cooks = kitchen && canOpen('kitchen') && !serves;
  const hasNews = (serves && (selfOrder || kitchen)) || cooks;

  useEffect(() => {
    if (!hasNews) return;
    // Server hanya mengabari pesanan web, jadi perangkat didaftarkan bila self order dinyalakan.
    void askPermission().then((granted) => {
      if (granted && selfOrder) void registerDevice();
    });
  }, [hasNews, selfOrder]);
  // Pindah outlet: pesanan yang sudah ada di outlet baru bukan pesanan baru.
  useEffect(() => {
    seen.current = null;
  }, [scope]);

  useEffect(() => {
    if (loading) return;
    const next = new Map(
      orders.map((order) => [
        String(order.id),
        String(isHeld(order) ? 'menunggu-bayar' : (order.kitchenStatus ?? '')),
      ]),
    );
    const before = seen.current;
    seen.current = next;
    if (!before || (!serves && !cooks)) return;
    for (const order of orders) {
      if (order.status === 'batal') continue;
      const id = String(order.id);
      const old = before.get(id);
      const stage = next.get(id);
      const number = order.queueNumber ?? order.receiptNumber;
      if (
        serves &&
        order.source === SELF_ORDER &&
        !isHeld(order) &&
        (old === undefined || old === 'menunggu-bayar')
      ) {
        announce(
          {
            kind: 'pesanan',
            tag: id,
            url: '/admin/orders',
            title: `Pesanan web ${number}`,
            body: `${describe(order)} · ${order.status === 'lunas' ? 'sudah dibayar' : 'bayar di kasir'}`,
          },
          openRef.current,
        );
      } else if (
        serves &&
        old !== undefined &&
        old !== 'siap' &&
        stage === 'siap'
      ) {
        announce(
          {
            kind: 'siap',
            tag: id,
            url: '/admin/orders',
            title: `Pesanan ${number} siap`,
            body: describe(order),
          },
          openRef.current,
        );
      }
      if (cooks && old !== 'diproses' && stage === 'diproses') {
        announce(
          {
            kind: 'dapur',
            tag: id,
            url: '/admin/kitchen',
            title: `Pesanan baru ${number}`,
            body: describe(order),
          },
          openRef.current,
        );
      }
    }
  }, [orders, loading, serves, cooks]);

  useEffect(() => {
    if (!serves || !selfOrder) return;
    const opened = new Date().toISOString();
    const calls = collection(db, 'waiter_calls');
    return onSnapshot(
      scope ? query(calls, where('outlet_id', '==', scope)) : calls,
      (snap) => {
        for (const change of snap.docChanges()) {
          const call = change.doc.data();
          if (change.type === 'removed' || call.created_at <= opened) continue;
          announce(
            {
              kind: 'pelayan',
              tag: change.doc.id,
              url: '/admin/orders',
              title: 'Panggilan pelayan',
              body: `${formatReceiptTable(call.table)} membutuhkan bantuan`,
            },
            openRef.current,
          );
        }
      },
      (e) => console.error('[pelayan]', e.message),
    );
  }, [serves, selfOrder, scope]);

  return null;
}
