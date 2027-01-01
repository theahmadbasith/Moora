import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { channelName } from '@/domain/channels';
import {
  useDbQuery,
  type StoreSettings,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import { printHtml } from '@/lib/print-helper';
import { labelPrinter, printImages } from '@/lib/printer';
import { formatReceiptTable } from '@/lib/utils';

/** Label gelas atau bungkus: satu label untuk tiap porsi. */
export default function VariantLabelModal({
  transaction: o,
  items,
  onClose,
}: {
  transaction: Transaction;
  items: TransactionItemRecord[];
  onClose: () => void;
}) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const sheet = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const total = items.reduce((n, i) => n + i.quantity, 0);
  const labels = items
    .flatMap((i) => Array.from({ length: i.quantity }, () => i))
    .map((item, n) => ({ item, n: n + 1 }));

  const print = async () => {
    setBusy(true);
    try {
      const images: string[] = [];
      for (const node of sheet.current!.children)
        images.push(
          await toPng(node as HTMLElement, {
            fontEmbedCSS: '',
            pixelRatio: 3,
            backgroundColor: '#ffffff',
            style: { margin: '0', border: '0' },
          }),
        );
      const printer = labelPrinter();
      if (printer) {
        await printImages(printer, images);
        toast.success(`${images.length} label dicetak.`);
      } else
        await printHtml(
          images.map((src) => `<img src="${src}">`).join(''),
          `Label ${o.receiptNumber}`,
          '@page{margin:5mm}img{width:50mm;margin-bottom:3mm;break-inside:avoid}',
        );
    } catch (e) {
      toast.error((e as Error).message || 'Label gagal dicetak.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-xl flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>Label {o.queueNumber ?? ''}</DialogTitle>
          <DialogDescription>
            {total} label, satu untuk tiap porsi
          </DialogDescription>
        </DialogHeader>
        <div
          ref={sheet}
          className="-mx-2 flex min-h-0 flex-1 flex-wrap content-start justify-center gap-3 overflow-auto rounded-xl bg-muted p-3"
        >
          {labels.map(({ item, n }) => (
            <div
              key={n}
              className="flex h-[174px] w-[232px] flex-col bg-white p-2.5 font-sans text-black"
            >
              <div className="flex items-baseline justify-between border-b border-black pb-1">
                <b className="text-2xl leading-none">{o.queueNumber ?? ''}</b>
                <span className="truncate pl-2 text-xs">
                  {store?.storeName}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[17px] font-bold leading-tight">
                {item.productName}
              </p>
              <p className="line-clamp-2 text-sm leading-tight">
                {item.selectedVariants?.map((v) => v.optionName).join(', ')}
              </p>
              {item.notes && (
                <p className="line-clamp-2 text-sm font-bold leading-tight">
                  * {item.notes}
                </p>
              )}
              <div className="mt-auto flex justify-between text-xs">
                <span className="truncate">
                  {[
                    o.customerName,
                    channelName(o.channel) ?? formatReceiptTable(o.tableNumber),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
                <span className="pl-2">
                  {n}/{total}
                </span>
              </div>
            </div>
          ))}
        </div>
        <Button
          className="h-12 text-base"
          disabled={busy}
          onClick={() => void print()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Printer />}Cetak{' '}
          {total} label
        </Button>
      </DialogContent>
    </Dialog>
  );
}
