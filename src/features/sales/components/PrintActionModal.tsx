import { useState } from 'react';
import { ChefHat, FileText, Tag } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import KitchenReceipt from '@/features/kitchen/components/KitchenReceipt';
import VariantLabelModal from '@/features/inventory/components/VariantLabelModal';
import Receipt from './Receipt';

interface Props {
  transaction: Transaction;
  items: TransactionItemRecord[];
  showKitchen?: boolean;
  onClose: () => void;
}

export default function PrintActionModal({
  transaction,
  items,
  showKitchen = false,
  onClose,
}: Props) {
  const [view, setView] = useState<'struk' | 'dapur' | 'label' | null>(null);
  const choices = [
    {
      id: 'struk' as const,
      icon: FileText,
      title:
        transaction.status === 'lunas'
          ? 'Struk pelanggan'
          : 'Tagihan sementara',
      note: 'Rincian harga dan pembayaran',
      show: true,
    },
    {
      id: 'dapur' as const,
      icon: ChefHat,
      title: 'Tiket dapur',
      note: 'Daftar menu tanpa harga',
      show: showKitchen,
    },
    {
      id: 'label' as const,
      icon: Tag,
      title: 'Label gelas',
      note: 'Satu label untuk tiap porsi',
      show: true,
    },
  ].filter((c) => c.show);
  if (view === 'struk')
    return (
      <Receipt transaction={transaction} items={items} onClose={onClose} />
    );
  if (view === 'dapur')
    return (
      <KitchenReceipt
        transaction={transaction}
        items={items}
        onClose={onClose}
      />
    );
  if (view === 'label')
    return (
      <VariantLabelModal
        transaction={transaction}
        items={items}
        onClose={onClose}
      />
    );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-left">
          <DialogTitle>Cetak</DialogTitle>
          <DialogDescription>{transaction.receiptNumber}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {choices.map(({ id, icon: Icon, title, note }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className="flex min-h-16 items-center gap-4 rounded-xl border px-4 text-left hover:bg-accent"
            >
              <Icon className="size-5 shrink-0 text-primary" />
              <span>
                <b className="block text-sm">{title}</b>
                <span className="text-sm text-muted-foreground">{note}</span>
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
