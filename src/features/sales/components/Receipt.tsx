import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import SlipActions from './SlipActions';
import { useReceipt } from './use-receipt';

export default function Receipt({
  onClose,
  transaction,
  items,
}: {
  onClose: () => void;
  transaction: Transaction;
  items: TransactionItemRecord[];
}) {
  const { slip, paper } = useReceipt(transaction, items);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>
            {transaction.status === 'lunas' ? 'Struk' : 'Tagihan'}{' '}
            {transaction.queueNumber ?? ''}
          </DialogTitle>
          <DialogDescription>{transaction.receiptNumber}</DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Struk"
          tabIndex={0}
          className="-mx-2 min-h-0 flex-1 overflow-auto rounded-xl bg-muted p-3"
        >
          {paper}
        </div>
        <SlipActions slip={slip} />
      </DialogContent>
    </Dialog>
  );
}
