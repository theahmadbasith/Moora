import { useState } from 'react';
import { CircleCheckBig, ClipboardList, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { EmptyState } from '@/components/ui/surface';
import { channelName } from '@/domain/channels';
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { formatReceiptTable } from '@/lib/utils';
import CancelOrderDialog from '@/features/sales/components/CancelOrderDialog';
import { useCashier } from './use-cashier';

/** Di bawah jumlah ini daftarnya masih terlihat sekaligus, jadi pencarian tidak perlu. */
const SEARCH_FROM = 6;
const placeOf = (bill: Transaction) =>
  channelName(bill.channel) ?? formatReceiptTable(bill.tableNumber);
const clock = (value: string | Date) =>
  new Date(value).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

/** Pesanan yang disimpan dan belum dibayar di outlet ini. */
export default function OpenBills({ onOpened }: { onOpened: () => void }) {
  const { bills, billItems, openBill, cancelBill, canSell } = useCashier();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [cancel, setCancel] = useState<Transaction | null>(null);
  const word = text.trim().toLowerCase();
  const itemsOf = (bill: Transaction) =>
    billItems.filter((item) => String(item.transactionId) === String(bill.id));
  const list = bills.filter(
    (bill) =>
      !word ||
      [
        bill.customerName,
        bill.queueNumber,
        bill.receiptNumber,
        placeOf(bill),
      ].some((value) => value?.toLowerCase().includes(word)),
  );
  const pick = (bill: Transaction) => {
    if (!openBill(bill)) return;
    setOpen(false);
    onOpened();
  };

  return (
    <>
      <Button
        variant="outline"
        className="h-11 shrink-0"
        onClick={() => setOpen(true)}
      >
        <ClipboardList />
        Belum dibayar
        {bills.length > 0 && (
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
            {bills.length}
          </span>
        )}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setText('');
        }}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="space-y-3 border-b px-4 pb-4 pt-5 text-left">
            <SheetTitle>Belum dibayar</SheetTitle>
            {bills.length >= SEARCH_FROM && (
              <SearchField
                label="Cari tagihan"
                placeholder="Cari nama, meja, atau nomor"
                value={text}
                onChange={setText}
              />
            )}
          </SheetHeader>
          {!list.length ? (
            <EmptyState
              icon={CircleCheckBig}
              title={
                bills.length
                  ? 'Tagihan tidak ditemukan'
                  : 'Semua pesanan sudah dibayar'
              }
              className="m-4"
            />
          ) : (
            <ul className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4 pb-[calc(1rem+var(--sab))]">
              {list.map((bill) => (
                <li
                  key={bill.id}
                  className="flex items-stretch overflow-hidden rounded-2xl border bg-card shadow-card"
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 gap-3 p-3.5 text-left hover:bg-accent"
                    onClick={() => pick(bill)}
                  >
                    {bill.queueNumber && (
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 font-bold tabular-nums text-primary">
                        {bill.queueNumber}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <b className="truncate">
                          {bill.customerName || placeOf(bill)}
                        </b>
                        <b className="shrink-0 tabular-nums">
                          {rp(bill.total - (Number(bill.paymentAmount) || 0))}
                        </b>
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {placeOf(bill)}, {clock(bill.date)}
                      </span>
                      <span className="mt-1 line-clamp-2 block text-sm">
                        {itemsOf(bill)
                          .map((item) => `${item.quantity} ${item.productName}`)
                          .join(', ')}
                      </span>
                    </span>
                  </button>
                  {canSell && (
                    <button
                      type="button"
                      aria-label={`Batalkan pesanan ${bill.queueNumber ?? bill.receiptNumber}`}
                      onClick={() => setCancel(bill)}
                      className="grid w-12 shrink-0 place-items-center border-l text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-[18px]" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SheetContent>
      </Sheet>
      {cancel && (
        <CancelOrderDialog
          order={cancel}
          onClose={() => setCancel(null)}
          onConfirm={async (reason) => {
            if (await cancelBill(cancel, reason)) setCancel(null);
          }}
        />
      )}
    </>
  );
}
