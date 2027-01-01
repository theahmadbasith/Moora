import { useState } from 'react';
import { ClipboardList, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { channelName } from '@/domain/channels';
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { formatReceiptTable } from '@/lib/utils';
import CancelOrderDialog from '@/features/sales/components/CancelOrderDialog';
import { useCashier } from './use-cashier';

/** Pesanan yang disimpan dan belum dibayar di outlet ini. */
export default function OpenBills({ onOpened }: { onOpened: () => void }) {
  const { bills, billItems, openBill, cancelBill, canSell } = useCashier();
  const [open, setOpen] = useState(false);
  const [cancel, setCancel] = useState<Transaction | null>(null);
  const itemsOf = (bill: Transaction) => billItems.filter(i => String(i.transactionId) === String(bill.id));
  return (
    <>
      <Button variant="outline" className="h-11 shrink-0" onClick={() => setOpen(true)}><ClipboardList />Belum dibayar{bills.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">{bills.length}</span>}</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b p-5 text-left"><SheetTitle>Belum dibayar</SheetTitle></SheetHeader>
          <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
            {!bills.length && <li className="p-10 text-center text-sm text-muted-foreground">Semua pesanan sudah dibayar.</li>}
            {bills.map(b => (
              <li key={b.id} className="flex items-stretch">
                <button type="button" className="min-w-0 flex-1 p-4 text-left hover:bg-accent" onClick={() => { if (openBill(b)) { setOpen(false); onOpened(); } }}>
                  <span className="flex items-baseline justify-between gap-3"><b className="truncate">{b.customerName || formatReceiptTable(b.tableNumber)}</b><span className="shrink-0 font-semibold tabular-nums">{rp(b.total - (Number(b.paymentAmount) || 0))}</span></span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{[b.queueNumber && `No. ${b.queueNumber}`, channelName(b.channel) ?? formatReceiptTable(b.tableNumber), new Date(b.date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ')}</span>
                  <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">{itemsOf(b).map(i => `${i.quantity} ${i.productName}`).join(', ')}</span>
                </button>
                {canSell && <button type="button" aria-label={`Batalkan pesanan ${b.queueNumber ?? b.receiptNumber}`} onClick={() => setCancel(b)} className="grid w-14 shrink-0 place-items-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="size-4" /></button>}
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
      {cancel && <CancelOrderDialog order={cancel} onClose={() => setCancel(null)} onConfirm={async reason => { if (await cancelBill(cancel, reason)) setCancel(null); }} />}
    </>
  );
}
