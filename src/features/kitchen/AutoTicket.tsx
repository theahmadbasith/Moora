import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { toast } from 'sonner';
import { useOutletFeatures } from '@/data/features';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { ticketLines, type Printed } from '@/domain/kitchen';
import {
  useDbQuery,
  type StoreSettings,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import { autoKitchenPrinter, printImage } from '@/lib/printer';
import KitchenTicket from './components/KitchenTicket';

const KEY = 'moora_dapur_tercetak';
/** Pesanan yang lebih lama dari ini tidak dicetak saat aplikasi baru dibuka. */
const FRESH_MS = 15 * 60_000;
const KEEP = 300;
const read = (): Record<string, Printed> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};
const remember = (id: string, printed: Printed) => {
  const all = read();
  delete all[id];
  localStorage.setItem(
    KEY,
    JSON.stringify(
      Object.fromEntries([...Object.entries(all), [id, printed]].slice(-KEEP)),
    ),
  );
};
interface Job {
  order: Transaction;
  items: TransactionItemRecord[];
  printed: Printed;
  extra: boolean;
}

/** Mencetak pesanan baru ke printer dapur di perangkat ini, apa pun halaman yang sedang terbuka. */
export default function AutoTicket() {
  const printer = autoKitchenPrinter();
  return printer ? <Watcher /> : null;
}

function Watcher() {
  const since = useMemo(() => new Date(Date.now() - FRESH_MS), []);
  const { outlets } = useOutletFeatures();
  const kitchens = useMemo(
    () =>
      new Set(outlets.filter((o) => o.kitchenEnabled).map((o) => String(o.id))),
    [outlets],
  );
  const { orders } = useOrders({ since });
  const waiting = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.kitchenStatus === 'diproses' &&
          o.status !== 'batal' &&
          kitchens.has(String(o.outletId)) &&
          (new Date(o.date) >= since || read()[String(o.id)]),
      ),
    [orders, kitchens, since],
  );
  const items = useOrderItems(waiting);
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const [job, setJob] = useState<Job | null>(null);
  const [tick, setTick] = useState(0);
  const paper = useRef<HTMLDivElement>(null);
  const failed = useRef(new Set<string>());

  useEffect(() => {
    if (job) return;
    const printed = read();
    for (const order of [...waiting].reverse()) {
      const id = String(order.id);
      const own = items.filter((i) => String(i.transactionId) === id);
      if (!own.length || failed.current.has(id)) continue;
      const next = ticketLines(own, printed[id]);
      if (next.lines.length) {
        setJob({
          order,
          items: next.lines,
          printed: next.printed,
          extra: next.extra,
        });
        return;
      }
    }
  }, [waiting, items, job, tick]);

  useEffect(() => {
    if (!job) return;
    const id = String(job.order.id);
    const send = async () => {
      const printer = autoKitchenPrinter();
      if (!printer || !paper.current) return;
      await printImage(
        printer,
        await toPng(paper.current, {
          fontEmbedCSS: '',
          pixelRatio: 3,
          backgroundColor: '#ffffff',
          style: { margin: '0' },
        }),
      );
    };
    const timer = setTimeout(() => {
      send()
        .then(
          () => remember(id, job.printed),
          (e) => {
            failed.current.add(id);
            toast.error(
              `Tiket dapur ${job.order.queueNumber ?? job.order.receiptNumber} gagal dicetak`,
              {
                description: (e as Error).message,
                duration: Infinity,
                action: {
                  label: 'Cetak lagi',
                  onClick: () => {
                    failed.current.delete(id);
                    setTick((n) => n + 1);
                  },
                },
              },
            );
          },
        )
        .finally(() => setJob(null));
    }, 100);
    return () => clearTimeout(timer);
  }, [job]);

  return (
    job && (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[-9999px] top-0"
      >
        <KitchenTicket
          ref={paper}
          order={job.order}
          items={job.items}
          store={store}
          extra={job.extra}
        />
      </div>
    )
  );
}
