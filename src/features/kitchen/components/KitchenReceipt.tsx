import { useRef, useState } from 'react';
import { saveFile, shareOrSaveFile } from '@/lib/native';
import { kitchenPrinter, printImage } from '@/lib/printer';
import { format } from 'date-fns';
import { toPng } from 'html-to-image';
import { Download, Share2, Printer, Loader2, ChefHat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import type { Transaction, StoreSettings, TransactionItemRecord } from '@/hooks/db-hooks';
import { universalPrint, printHtmlContent } from '@/lib/print-helper';
import { formatReceiptTable } from '@/lib/utils';

interface KitchenReceiptProps {
  open: boolean;
  onClose: () => void;
  transaction: Transaction;
  items: TransactionItemRecord[];
  storeSettings?: StoreSettings;
}

export default function KitchenReceipt({ open, onClose, transaction, items, storeSettings }: KitchenReceiptProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  const [downloading, setDownloading] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [printing, setPrinting] = useState<boolean>(false);

  const fileName = `Tiket-Dapur-${transaction.receiptNumber}.png`;

  const capture = async (): Promise<string> => {
    if (!receiptRef.current) throw new Error('Tiket belum siap. Coba lagi.');
    return toPng(receiptRef.current, { cacheBust: true, fontEmbedCSS: '', pixelRatio: 3, backgroundColor: '#ffffff', style: { transform: 'none', animation: 'none', transition: 'none' } });
  };
  const run = async (setBusy: (busy: boolean) => void, work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.error((e as Error)?.message || 'Tiket dapur gagal diproses.');
    } finally { setBusy(false); }
  };

  const handleDownload = () => run(setDownloading, async () => {
    if (await saveFile(fileName, await capture())) toast.success('Tiket dapur disimpan.');
  });
  const handleShare = () => run(setSharing, async () => {
    await shareOrSaveFile({ fileName, dataUrl: await capture(), title: `Tiket dapur ${transaction.receiptNumber}` });
  });
  const handlePrint = () => run(setPrinting, async () => {
    const image = await capture();
    const printer = kitchenPrinter();
    if (printer) { await printImage(printer, image); toast.success('Tiket dapur dicetak.'); return; }
    if (!(await printHtmlContent(image, `Dapur_${transaction.receiptNumber}`))) await universalPrint(image, `Dapur_${transaction.receiptNumber}`);
  });

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md w-[95vw] max-h-[90vh] overflow-y-auto rounded-2xl p-6 bg-slate-50 border-none">
        <DialogHeader className="mb-2">
          <DialogTitle className="text-center text-slate-800 flex items-center justify-center gap-2">
            <ChefHat className="text-orange-500 w-6 h-6" />
            Tiket Dapur
          </DialogTitle>
        </DialogHeader>

        {/* Preview Struk HTML */}
        <div 
          ref={receiptRef} 
          className="relative bg-white text-slate-900 p-5 rounded-lg mx-auto shadow-sm border-2 border-slate-200" 
          style={{ width: '300px', fontFamily: "'Courier New', Courier, monospace" }}
        >
          <div className="text-center mb-3">
            <p className="font-bold text-sm tracking-widest uppercase">{storeSettings?.storeName || 'Toko'}</p>
            <div className="mt-1.5 text-xs font-black tracking-widest uppercase border border-slate-400 rounded px-2 py-0.5 inline-block">
              TIKET DAPUR
            </div>
          </div>

          <div className="border-t-2 border-dashed border-slate-300 my-3" />

          <div className="text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">No. Order</span>
              <span className="font-bold">{transaction.receiptNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Waktu</span>
              <span>{format(new Date(transaction.date), 'dd/MM/yy HH:mm')}</span>
            </div>
            {transaction.customerName && (
              <div className="flex justify-between">
                <span className="text-slate-500">Pemesan</span>
                <span className="font-semibold">{transaction.customerName}</span>
              </div>
            )}
            <div className="flex justify-between items-center border border-slate-300 p-2 rounded-md mt-2">
              <span className="text-slate-600 font-bold text-xs">MEJA</span>
              <span className="font-black text-lg">{formatReceiptTable(transaction.tableNumber)}</span>
            </div>
          </div>

          <div className="border-t-2 border-dashed border-slate-300 my-3" />

          <div className="space-y-4 min-h-[100px]">
            {items.map((item, i) => (
              <div key={i} className="flex gap-2">
                <div className="font-black text-base w-7 shrink-0">
                  {item.quantity}x
                </div>
                <div className="flex-1">
                  <span className="font-bold text-sm uppercase leading-tight block">
                    {item.productName}
                  </span>
                  
                  {item.selectedVariants && item.selectedVariants.length > 0 && (
                    <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                      + {item.selectedVariants.map(v => v.optionName).join(', ')}
                    </div>
                  )}
                  
                  {item.notes && (
                    <div className="text-[11px] italic text-slate-600 mt-0.5 font-semibold">
                      📝 {item.notes}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t-2 border-dashed border-slate-300 mt-4 mb-2" />

          <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            -- SELESAI --
          </p>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-3 mt-4">
          <Button 
            variant="outline" 
            className="flex flex-col items-center gap-2 h-auto py-3.5 bg-white hover:bg-slate-50 border-slate-200" 
            onClick={handleDownload} 
            disabled={downloading || sharing || printing}
          >
            {downloading ? <Loader2 className="w-5 h-5 animate-spin text-orange-500" /> : <Download className="w-5 h-5 text-slate-600" />}
            <span className="text-[11px] font-medium text-slate-600">Unduh</span>
          </Button>

          <Button 
            variant="outline" 
            className="flex flex-col items-center gap-2 h-auto py-3.5 bg-white hover:bg-slate-50 border-slate-200" 
            onClick={handleShare} 
            disabled={downloading || sharing || printing}
          >
            {sharing ? <Loader2 className="w-5 h-5 animate-spin text-orange-500" /> : <Share2 className="w-5 h-5 text-slate-600" />}
            <span className="text-[11px] font-medium text-slate-600">Bagikan</span>
          </Button>

          <Button 
            variant="outline" 
            className="flex flex-col items-center gap-2 h-auto py-3.5 bg-white hover:bg-slate-50 border-slate-200" 
            onClick={handlePrint} 
            disabled={downloading || sharing || printing}
          >
            {printing ? <Loader2 className="w-5 h-5 animate-spin text-orange-500" /> : <Printer className="w-5 h-5 text-slate-600" />}
            <span className="text-[11px] font-medium text-slate-600">Cetak</span>
          </Button>
        </div>

        <Button 
          variant="secondary" 
          className="w-full mt-2 rounded-xl py-5 font-bold shadow-sm" 
          onClick={onClose}
        >
          Tutup
        </Button>
      </DialogContent>
    </Dialog>
  );
}
