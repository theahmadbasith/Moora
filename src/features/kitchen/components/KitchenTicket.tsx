import { forwardRef } from 'react';
import { channelName } from '@/domain/channels';
import { readReceiptConfig } from '@/domain/receipt';
import { Paper, Rule } from '@/features/sales/components/ReceiptPaper';
import type {
  StoreSettings,
  Transaction,
  TransactionItemRecord,
} from '@/hooks/db-hooks';
import { kitchenPrinter } from '@/lib/printer';
import { formatReceiptTable } from '@/lib/utils';

interface Props {
  order: Transaction;
  items: TransactionItemRecord[];
  store?: StoreSettings;
  extra?: boolean;
}

/** Tiket untuk dapur: huruf besar dan tanpa harga, supaya terbaca dari jauh. */
const KitchenTicket = forwardRef<HTMLDivElement, Props>(
  ({ order, items, store, extra }, ref) => {
    const config = readReceiptConfig(store);
    const paper =
      kitchenPrinter()?.paperSize === '80mm'
        ? '80mm'
        : kitchenPrinter()
          ? '58mm'
          : config.paper;
    return (
      <Paper
        ref={ref}
        config={{ font: 'sans-serif', size: 14, lineHeight: 'normal', paper }}
      >
        <p className="text-center font-bold">
          {extra ? 'TAMBAHAN' : 'TIKET DAPUR'}
        </p>
        <p className="text-center text-[2.6em] font-bold leading-none">
          {order.queueNumber ?? order.receiptNumber.slice(-4)}
        </p>
        <p className="mt-1 text-center text-[1.3em] font-bold">
          {channelName(order.channel) ?? formatReceiptTable(order.tableNumber)}
          {order.channelRef && ` ${order.channelRef}`}
        </p>
        {order.customerName && (
          <p className="text-center">{order.customerName}</p>
        )}
        <Rule solid />
        {items.map((i, n) => (
          <div key={n} className="flex gap-2 py-1">
            <b className="w-8 shrink-0 text-[1.25em] leading-tight">
              {i.quantity}x
            </b>
            <div className="min-w-0">
              <p className="text-[1.15em] font-bold leading-tight">
                {i.productName}
              </p>
              {!!i.selectedVariants?.length && (
                <p>{i.selectedVariants.map((v) => v.optionName).join(', ')}</p>
              )}
              {i.notes && <p className="font-bold">* {i.notes}</p>}
            </div>
          </div>
        ))}
        {order.remarks && (
          <p className="border-2 border-black p-1 font-bold">{order.remarks}</p>
        )}
        <Rule />
        <p className="text-center text-[0.85em]">
          {new Date(order.date).toLocaleString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })}
          , {order.receiptNumber}
        </p>
      </Paper>
    );
  },
);
KitchenTicket.displayName = 'KitchenTicket';
export default KitchenTicket;
