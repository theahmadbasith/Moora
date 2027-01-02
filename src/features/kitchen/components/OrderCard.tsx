import { memo, useState } from 'react';
import { Check, Clock, Printer } from 'lucide-react';
import { channelName } from '@/domain/channels';
import { urgencyOf, type Urgency } from '@/domain/kitchen';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { cn, formatReceiptTable } from '@/lib/utils';
import type { Stage } from '../constants';

interface Props {
  order: Transaction;
  items: TransactionItemRecord[];
  stage: Stage;
  now: number;
  onPrint: (o: Transaction) => void;
  onNext: (o: Transaction) => void;
}

const WAIT: Record<Urgency, string> = {
  baru: 'bg-muted',
  'perlu-cepat': 'bg-amber-200 text-amber-950',
  terlambat: 'bg-red-600 text-white',
};
const waitText = (minutes: number): string =>
  minutes < 60
    ? `${minutes} mnt`
    : `${Math.floor(minutes / 60)} j ${minutes % 60} m`;

const OrderCard = memo(
  ({ order: o, items, stage, now, onPrint, onNext }: Props) => {
    /** Centang hanya pengingat di layar ini, jadi tidak disimpan dan tidak menambah biaya database. */
    const [checked, setChecked] = useState<Set<string>>(() => new Set());
    const minutes = Math.max(
      0,
      Math.floor((now - new Date(o.date).getTime()) / 60_000),
    );
    const urgency = urgencyOf(minutes);
    const toggle = (id: string) =>
      setChecked((old) => {
        const next = new Set(old);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    return (
      <article
        aria-label={`Pesanan ${o.queueNumber ?? o.receiptNumber}`}
        className={cn(
          'overflow-hidden rounded-2xl border bg-card shadow-sm',
          urgency === 'terlambat' && 'border-red-600 ring-1 ring-red-600',
        )}
      >
        <div className={cn('h-1.5', stage.bar)} />
        <header className="flex items-start gap-3 p-3.5 pb-3">
          <div className="min-w-0 flex-1">
            <p className="text-3xl font-extrabold leading-none tabular-nums">
              {o.queueNumber ?? o.receiptNumber.slice(-4)}
            </p>
            <p className="mt-1.5 text-base font-semibold leading-snug">
              {channelName(o.channel) ?? formatReceiptTable(o.tableNumber)}
              {o.channelRef && ` ${o.channelRef}`}
            </p>
            {o.customerName && (
              <p className="truncate text-sm text-muted-foreground">
                {o.customerName}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span
              className={cn(
                'flex h-8 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums',
                WAIT[urgency],
              )}
            >
              <Clock aria-hidden="true" className="size-3.5" />
              {waitText(minutes)}
            </span>
            <button
              type="button"
              aria-label={`Cetak tiket ${o.queueNumber ?? o.receiptNumber}`}
              onClick={() => onPrint(o)}
              className="-mr-1 grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
            >
              <Printer className="size-[18px]" />
            </button>
          </div>
        </header>
        {/* Catatan dibaca sebelum daftar menunya, bukan sesudah makanannya jadi. */}
        {o.remarks && (
          <p className="border-t bg-amber-100 px-3.5 py-2 text-sm font-semibold text-amber-950">
            {o.remarks}
          </p>
        )}
        <ul className="divide-y border-y">
          {items.map((i) => {
            const id = String(i.id);
            const done = checked.has(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  onClick={() => toggle(id)}
                  className="flex min-h-12 w-full items-start gap-3 px-3.5 py-2.5 text-left active:bg-muted"
                >
                  <b
                    className={cn(
                      'grid h-7 min-w-7 shrink-0 place-items-center rounded-lg px-1 text-base leading-none tabular-nums',
                      done ? 'bg-emerald-600 text-white' : 'bg-muted',
                    )}
                  >
                    {done ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : (
                      i.quantity
                    )}
                  </b>
                  <span className={cn('min-w-0 flex-1', done && 'opacity-50')}>
                    <span
                      className={cn(
                        'block text-base font-semibold leading-snug',
                        done && 'line-through',
                      )}
                    >
                      {done && `${i.quantity} `}
                      {i.productName}
                    </span>
                    {!!i.selectedVariants?.length && (
                      <span className="block text-sm text-muted-foreground">
                        {i.selectedVariants.map((v) => v.optionName).join(', ')}
                      </span>
                    )}
                    {i.notes && (
                      <span className="mt-1 block rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-950">
                        {i.notes}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="p-2.5">
          <button
            type="button"
            onClick={() => onNext(o)}
            className={cn(
              'h-12 w-full rounded-xl text-base font-semibold text-white active:scale-[0.98]',
              stage.button,
            )}
          >
            {stage.action}
          </button>
        </div>
      </article>
    );
  },
);
OrderCard.displayName = 'OrderCard';
export default OrderCard;
