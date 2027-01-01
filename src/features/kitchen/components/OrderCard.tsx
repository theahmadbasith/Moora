import { memo } from 'react';
import { Clock, Printer } from 'lucide-react';
import { channelName } from '@/domain/channels';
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

const OrderCard = memo(
  ({ order: o, items, stage, now, onPrint, onNext }: Props) => {
    const minutes = Math.max(
      0,
      Math.floor((now - new Date(o.date).getTime()) / 60_000),
    );
    return (
      <article
        aria-label={`Pesanan ${o.queueNumber ?? o.receiptNumber}`}
        className="overflow-hidden rounded-2xl border bg-card shadow-sm"
      >
        <div className={cn('h-1.5', stage.bar)} />
        <header className="flex items-start gap-3 p-3.5 pb-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-3xl font-bold leading-none tabular-nums">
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
          <span
            className={cn(
              'flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums',
              minutes < 10
                ? 'bg-muted'
                : minutes < 20
                  ? 'bg-amber-200 text-amber-950'
                  : 'bg-red-600 text-white',
            )}
          >
            <Clock className="size-3.5" />
            {minutes < 60
              ? `${minutes} mnt`
              : `${Math.floor(minutes / 60)} j ${minutes % 60} m`}
          </span>
        </header>
        <ul className="divide-y border-y">
          {items.map((i) => (
            <li key={i.id} className="flex gap-3 px-3.5 py-2.5">
              <b className="w-8 shrink-0 text-lg leading-tight tabular-nums">
                {i.quantity}x
              </b>
              <div className="min-w-0">
                <p className="text-base font-semibold leading-tight">
                  {i.productName}
                </p>
                {!!i.selectedVariants?.length && (
                  <p className="text-sm text-muted-foreground">
                    {i.selectedVariants.map((v) => v.optionName).join(', ')}
                  </p>
                )}
                {i.notes && (
                  <p className="mt-1 rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-950">
                    {i.notes}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
        {o.remarks && (
          <p className="border-b bg-amber-100 px-3.5 py-2 text-sm font-semibold text-amber-950">
            {o.remarks}
          </p>
        )}
        <div className="flex gap-2 p-2.5">
          <button
            type="button"
            aria-label={`Cetak tiket ${o.queueNumber ?? o.receiptNumber}`}
            onClick={() => onPrint(o)}
            className="grid size-12 shrink-0 place-items-center rounded-xl border hover:bg-accent"
          >
            <Printer className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => onNext(o)}
            className={cn(
              'h-12 flex-1 rounded-xl text-base font-semibold text-white active:scale-[0.98]',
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
