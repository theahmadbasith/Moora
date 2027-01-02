import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MoreHorizontal, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { useSync } from '@/data/sync';
import { channelName } from '@/domain/channels';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { autoPrintReceipt } from '@/lib/printer';
import PrintActionModal from './PrintActionModal';
import { useReceipt } from './use-receipt';

/** Layar setelah bayar: kembalian paling besar, lalu struk. */
export default function SaleDone({
  transaction,
  items,
  onClose,
}: {
  transaction: Transaction;
  items: TransactionItemRecord[];
  onClose: () => void;
}) {
  const { slip, paper, outlet, methodName } = useReceipt(transaction, items);
  const [more, setMore] = useState(false);
  const { online } = useSync();
  useEffect(() => {
    if (!autoPrintReceipt()) return;
    const timer = setTimeout(() => void slip.print(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, []);
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-md">
          <div className="flex flex-col items-center gap-1 pt-2 text-center">
            <CheckCircle2 className="size-14 text-emerald-600" />
            <DialogTitle className="text-xl">
              Pesanan {transaction.queueNumber} lunas
            </DialogTitle>
            <DialogDescription>
              {rp(transaction.total)},{' '}
              {channelName(transaction.channel) ?? methodName}
            </DialogDescription>
          </div>
          {transaction.change > 0 && (
            <p className="rounded-2xl bg-emerald-100 p-4 text-center text-sm text-emerald-950">
              Kembalian
              <b
                data-testid="kembalian"
                className="block text-4xl tabular-nums"
              >
                {rp(transaction.change)}
              </b>
            </p>
          )}
          {!online && (
            <p className="rounded-xl bg-muted p-3 text-center text-sm">
              Tanpa internet. Pesanan tersimpan di perangkat ini dan dikirim
              otomatis saat online.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-14 text-base"
              disabled={!!slip.busy}
              onClick={() => void slip.print()}
            >
              {slip.busy === 'cetak' ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Printer />
              )}
              Cetak struk
            </Button>
            <Button
              variant="outline"
              className="h-14 text-base"
              disabled={!!slip.busy}
              onClick={() => void slip.whatsapp()}
            >
              {slip.busy === 'wa' ? (
                <Loader2 className="animate-spin" />
              ) : (
                <WhatsAppIcon />
              )}
              WhatsApp
            </Button>
            <Button
              variant="ghost"
              className="col-span-2 h-11"
              onClick={() => setMore(true)}
            >
              <MoreHorizontal />
              Lihat struk dan cetak lainnya
            </Button>
          </div>
          <Button autoFocus className="h-14 text-base" onClick={onClose}>
            Transaksi baru
          </Button>
          {/* Struk digambar di luar layar supaya bisa langsung dicetak tanpa membuka pratinjau. */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-[-9999px] top-0"
          >
            {paper}
          </div>
        </DialogContent>
      </Dialog>
      {more && (
        <PrintActionModal
          transaction={transaction}
          items={items}
          showKitchen={outlet?.kitchenEnabled === true}
          onClose={() => setMore(false)}
        />
      )}
    </>
  );
}
