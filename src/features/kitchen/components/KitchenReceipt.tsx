import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import SlipActions from '@/features/sales/components/SlipActions';
import {
  useDbQuery,
  type StoreSettings,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { kitchenPrinter } from '@/lib/printer';
import KitchenTicket from './KitchenTicket';

export default function KitchenReceipt({
  transaction,
  items,
  onClose,
}: {
  transaction: Transaction;
  items: TransactionItemRecord[];
  onClose: () => void;
}) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const slip = useSlip(
    `Tiket-Dapur-${transaction.receiptNumber}`,
    kitchenPrinter,
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>Tiket dapur {transaction.queueNumber ?? ''}</DialogTitle>
          <DialogDescription>{transaction.receiptNumber}</DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Tiket dapur"
          tabIndex={0}
          className="-mx-2 min-h-0 flex-1 overflow-auto rounded-xl bg-muted p-3"
        >
          <KitchenTicket
            ref={slip.ref}
            order={transaction}
            items={items}
            store={store}
          />
        </div>
        <SlipActions slip={slip} />
      </DialogContent>
    </Dialog>
  );
}
