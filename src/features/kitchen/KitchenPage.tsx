import { useEffect, useMemo, useRef, useState } from 'react';
import { startOfDay } from 'date-fns';
import { Flame, History, Maximize, Minimize } from 'lucide-react';
import { toast } from 'sonner';
import { advanceOrder } from '@/data/order-service';
import { useOutletFeatures } from '@/data/features';
import { useOutletScope } from '@/data/scope';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { nextStage, STAGE_LABEL } from '@/domain/kitchen';
import KitchenReceipt from '@/features/kitchen/components/KitchenReceipt';
import { useDbQuery, type StoreSettings, type Transaction } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import HistoryView from './components/HistoryView';
import KanbanColumn from './components/KanbanColumn';
import { getStageConfigs, STEP_ORDER, type KanbanStepKey } from './constants';

const beep = typeof Audio === 'undefined' ? null : new Audio('/beep.mp3');
const time = (o: Transaction) => new Date(o.date).getTime();

export default function KitchenPage() {
  const scope = useOutletScope();
  const { outlets } = useOutletFeatures();
  const kitchens = outlets.filter(o => o.kitchenEnabled === true);
  const [chosen, setChosen] = useState('');
  const outlet = kitchens.find(o => String(o.id) === (scope ?? chosen)) ?? kitchens[0];
  const store = useDbQuery<StoreSettings>('storeSettings')[0];

  const [tab, setTab] = useState<'aktif' | 'riwayat'>('aktif');
  const [step, setStep] = useState<KanbanStepKey>('diproses');
  const [now, setNow] = useState(() => new Date());
  const [ticket, setTicket] = useState<Transaction | null>(null);
  const [full, setFull] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const busy = useRef(new Set<string>());

  // Jam tunggu di tiket diperbarui tiap menit; pergantian hari ikut mengosongkan riwayat.
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  // Layar dapur tidak boleh padam saat menunggu pesanan.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const hold = () => { if (document.visibilityState === 'visible') (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => {}); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => {}); };
  }, []);

  const today = startOfDay(now).getTime();
  const since = useMemo(() => new Date(today), [today]);
  const { orders, loading } = useOrders({ since, outletId: outlet ? String(outlet.id) : '-' });
  const shown = useMemo(() => orders.filter(o => o.status !== 'batal' && o.kitchenStatus && o.kitchenStatus !== 'pending'), [orders]);
  const items = useOrderItems(shown);
  const configs = useMemo(() => getStageConfigs(outlet?.deliveryMode), [outlet?.deliveryMode]);
  const byStep = useMemo(() => Object.fromEntries(STEP_ORDER.map(key => [key, shown.filter(o => o.kitchenStatus === key).sort((a, b) => time(a) - time(b))])) as Record<KanbanStepKey, Transaction[]>, [shown]);
  const done = useMemo(() => shown.filter(o => o.kitchenStatus === 'diantarkan' && time(o) >= today), [shown, today]);
  const active = STEP_ORDER.reduce((sum, key) => sum + byStep[key].length, 0);

  const advance = async (bill: Transaction) => {
    const id = String(bill.id);
    const to = nextStage(bill.kitchenStatus);
    if (!to || busy.current.has(id)) return;
    busy.current.add(id);
    if (beep) { beep.currentTime = 0; void beep.play().catch(() => {}); }
    try {
      await advanceOrder(id, to);
      toast.success(`${bill.receiptNumber}: ${STAGE_LABEL[to]}`);
    } catch (e) { toast.error((e as Error).message || 'Gagal memperbarui pesanan. Coba lagi.'); } finally { busy.current.delete(id); }
  };

  const column = (key: KanbanStepKey) => (
    <KanbanColumn key={key} stepKey={key} config={configs[key]} bills={byStep[key]} currentTime={now} onPrintAction={setTicket} onNextStep={advance} allTxItems={items} />
  );

  return (
    <div ref={board} className={cn('flex min-h-0 flex-col gap-4', full ? 'h-screen bg-background p-4' : 'h-[calc(100dvh-10rem)]')}>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="flex rounded-xl border bg-card p-1" role="tablist">
          {([['aktif', 'Pesanan', Flame, active], ['riwayat', 'Riwayat hari ini', History, done.length]] as const).map(([id, label, Icon, count]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cn('flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium', tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
              <Icon className="size-4" />{label}<span className="tabular-nums">{count}</span>
            </button>
          ))}
        </div>
        {!scope && kitchens.length > 1 && (
          <select aria-label="Outlet" value={String(outlet?.id ?? '')} onChange={e => setChosen(e.target.value)} className="h-11 rounded-xl border bg-card px-3 text-sm font-medium">
            {kitchens.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}
          </select>
        )}
        {loading && <span className="text-xs text-muted-foreground">Memuat pesanan...</span>}
        {document.fullscreenEnabled && (
          <button type="button" aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'} className="ml-auto grid size-11 place-items-center rounded-xl border bg-card hover:bg-muted"
            onClick={() => void (full ? document.exitFullscreen() : board.current?.requestFullscreen())?.catch(console.warn)}>{full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}</button>
        )}
      </div>

      {tab === 'riwayat' ? <HistoryView bills={done} allTxItems={items} onPrint={setTicket} deliveryMode={outlet?.deliveryMode} /> : (
        <>
          <div className="hidden min-h-0 flex-1 gap-4 md:grid md:grid-cols-2 xl:grid-cols-4">{STEP_ORDER.map(column)}</div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 md:hidden">
            <div className="flex shrink-0 gap-1.5 overflow-x-auto" role="tablist">
              {STEP_ORDER.map(key => {
                const Icon = configs[key].Icon;
                return (
                  <button key={key} type="button" role="tab" aria-selected={step === key} onClick={() => setStep(key)}
                    className={cn('flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold', step === key ? configs[key].countBadge : 'bg-card text-muted-foreground')}>
                    <Icon className="size-3.5" />{configs[key].shortLabel}{byStep[key].length > 0 && <span className="tabular-nums">{byStep[key].length}</span>}
                  </button>
                );
              })}
            </div>
            <div className="min-h-0 flex-1">{column(step)}</div>
          </div>
        </>
      )}

      {ticket && <KitchenReceipt open onClose={() => setTicket(null)} transaction={ticket} items={items.filter(i => String(i.transactionId) === String(ticket.id))} storeSettings={store} />}
    </div>
  );
}
