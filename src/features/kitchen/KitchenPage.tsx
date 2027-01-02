import { useEffect, useMemo, useRef, useState } from 'react';
import { startOfDay } from 'date-fns';
import { Flame, History, Maximize, Minimize } from 'lucide-react';
import { toast } from 'sonner';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Segmented } from '@/components/ui/segmented';
import { advanceOrder } from '@/data/order-service';
import { useOutletFeatures } from '@/data/features';
import { useOutletScope } from '@/data/scope';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { cookTotals, nextStage, STAGE_LABEL } from '@/domain/kitchen';
import { serviceMode } from '@/domain/service-mode';
import KitchenReceipt from '@/features/kitchen/components/KitchenReceipt';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import CookSummary from './components/CookSummary';
import DoneList from './components/DoneList';
import OrderCard from './components/OrderCard';
import { stagesFor, STEP_ORDER, type Step } from './constants';

const beep = typeof Audio === 'undefined' ? null : new Audio('/beep.mp3');
const NO_ITEMS: TransactionItemRecord[] = [];
const time = (o: Transaction) => new Date(o.date).getTime();

export default function KitchenPage() {
  const scope = useOutletScope();
  const { outlets } = useOutletFeatures();
  const kitchens = outlets.filter((o) => o.kitchenEnabled === true);
  const [chosen, setChosen] = useState('');
  const outlet =
    kitchens.find((o) => String(o.id) === (scope ?? chosen)) ?? kitchens[0];

  const [tab, setTab] = useState<'aktif' | 'riwayat'>('aktif');
  const [step, setStep] = useState<Step>('diproses');
  const [now, setNow] = useState(() => new Date());
  const [ticket, setTicket] = useState<Transaction | null>(null);
  const [full, setFull] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const busy = useRef(new Set<string>());

  // Jam tunggu di tiket diperbarui tiap menit; pergantian hari ikut mengosongkan riwayat.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const today = startOfDay(now).getTime();
  const since = useMemo(() => new Date(today), [today]);
  const { orders, loading } = useOrders({
    since,
    outletId: outlet ? String(outlet.id) : '-',
  });
  const shown = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'batal' &&
          o.kitchenStatus &&
          o.kitchenStatus !== 'pending',
      ),
    [orders],
  );
  const items = useOrderItems(shown);
  const stages = useMemo(
    () =>
      stagesFor(
        outlet?.deliveryMode === 'ambil' ||
          (!!outlet && serviceMode(outlet) !== 'meja'),
      ),
    [outlet],
  );
  const byOrder = useMemo(() => {
    const map = new Map<string, TransactionItemRecord[]>();
    for (const i of items)
      map.set(String(i.transactionId), [
        ...(map.get(String(i.transactionId)) ?? []),
        i,
      ]);
    return map;
  }, [items]);
  const byStep = useMemo(
    () =>
      Object.fromEntries(
        STEP_ORDER.map((key) => [
          key,
          shown
            .filter((o) => o.kitchenStatus === key)
            .sort((a, b) => time(a) - time(b)),
        ]),
      ) as Record<Step, Transaction[]>,
    [shown],
  );
  const done = useMemo(
    () =>
      shown.filter((o) => o.kitchenStatus === 'diantarkan' && time(o) >= today),
    [shown, today],
  );
  const totals = useMemo(
    () =>
      cookTotals(
        [...byStep.diproses, ...byStep.dimasak].flatMap(
          (o) => byOrder.get(String(o.id)) ?? NO_ITEMS,
        ),
      ),
    [byStep, byOrder],
  );
  const active = STEP_ORDER.reduce((sum, key) => sum + byStep[key].length, 0);

  const advance = async (
    bill: Transaction,
    to = nextStage(bill.kitchenStatus),
  ) => {
    const id = String(bill.id);
    if (!to || busy.current.has(id)) return;
    busy.current.add(id);
    if (beep) {
      beep.currentTime = 0;
      void beep.play().catch(() => {});
    }
    try {
      await advanceOrder(id, to);
      toast.success(
        `Pesanan ${bill.queueNumber ?? bill.receiptNumber}: ${STAGE_LABEL[to]}`,
      );
    } catch (e) {
      toast.error(
        (e as Error).message || 'Gagal memperbarui pesanan. Coba lagi.',
      );
    } finally {
      busy.current.delete(id);
    }
  };

  const column = (key: Step) => {
    const { label, empty, icon: Icon, badge } = stages[key];
    return (
      <section
        key={key}
        aria-label={label}
        className="flex min-h-0 flex-col overflow-hidden rounded-2xl bg-muted"
      >
        <h2 className="flex h-14 shrink-0 items-center gap-2.5 px-4 font-semibold">
          <Icon className="size-5" />
          <span className="flex-1">{label}</span>
          <span
            className={cn(
              'grid h-7 min-w-7 place-items-center rounded-full px-2 text-sm tabular-nums',
              byStep[key].length ? badge : 'text-muted-foreground',
            )}
          >
            {byStep[key].length}
          </span>
        </h2>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2.5 pb-2.5">
          {byStep[key].map((o) => (
            <OrderCard
              key={String(o.id)}
              order={o}
              items={byOrder.get(String(o.id)) ?? NO_ITEMS}
              stage={stages[key]}
              now={now.getTime()}
              onPrint={setTicket}
              onNext={(o) => void advance(o)}
            />
          ))}
          {!byStep[key].length && (
            <div className="grid place-items-center gap-3 px-4 py-14 text-center text-sm text-muted-foreground">
              <Icon
                aria-hidden="true"
                className="size-9 opacity-40"
                strokeWidth={1.5}
              />
              {empty}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div
      ref={board}
      className={cn(
        'flex min-h-0 flex-col gap-3',
        full ? 'h-screen bg-background p-4' : 'h-[calc(100dvh-10rem)]',
      )}
    >
      <div className="flex shrink-0 items-center gap-2">
        <Segmented
          label="Tampilan dapur"
          as="tab"
          value={tab}
          onChange={setTab}
          className="min-w-0 max-sm:flex-1 sm:w-80"
          fill
          options={[
            {
              value: 'aktif',
              label: 'Pesanan',
              icon: <Flame />,
              count: active,
            },
            {
              value: 'riwayat',
              label: 'Selesai',
              icon: <History />,
              count: done.length,
            },
          ]}
        />
        {!scope && kitchens.length > 1 && (
          <SelectBox
            label="Outlet"
            value={String(outlet?.id ?? '')}
            onChange={(value) => setChosen(value)}
            options={optionsOf(kitchens)}
            className="w-40 sm:w-56"
          />
        )}
        {loading && (
          <span className="text-xs text-muted-foreground max-sm:sr-only">
            Memuat pesanan...
          </span>
        )}
        {document.fullscreenEnabled && (
          <button
            type="button"
            aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'}
            className="ml-auto grid size-12 shrink-0 place-items-center rounded-xl border bg-card hover:bg-muted"
            onClick={() =>
              void (
                full
                  ? document.exitFullscreen()
                  : board.current?.requestFullscreen()
              )?.catch(console.warn)
            }
          >
            {full ? (
              <Minimize className="size-5" />
            ) : (
              <Maximize className="size-5" />
            )}
          </button>
        )}
      </div>

      {tab === 'riwayat' ? (
        <DoneList
          orders={done}
          items={items}
          onPrint={setTicket}
          onUndo={(o) => void advance(o, 'siap')}
        />
      ) : (
        <>
          <CookSummary totals={totals} />
          <div className="hidden min-h-0 flex-1 gap-3 md:grid md:grid-cols-4">
            {STEP_ORDER.map(column)}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 md:hidden">
            <div
              role="tablist"
              aria-label="Tahap pesanan"
              className="grid shrink-0 grid-cols-4 gap-1.5"
            >
              {STEP_ORDER.map((key) => {
                const { icon: Icon, short, badge, label } = stages[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-label={label}
                    aria-selected={step === key}
                    onClick={() => setStep(key)}
                    className={cn(
                      'relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium',
                      step === key ? badge : 'bg-card text-muted-foreground',
                    )}
                  >
                    <Icon className="size-5" />
                    <span className="max-w-full truncate px-1">{short}</span>
                    {byStep[key].length > 0 && (
                      <span className="absolute right-1.5 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-[11px] font-bold tabular-nums text-background">
                        {byStep[key].length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="min-h-0 flex-1">{column(step)}</div>
          </div>
        </>
      )}

      {ticket && (
        <KitchenReceipt
          onClose={() => setTicket(null)}
          transaction={ticket}
          items={byOrder.get(String(ticket.id)) ?? NO_ITEMS}
        />
      )}
    </div>
  );
}
