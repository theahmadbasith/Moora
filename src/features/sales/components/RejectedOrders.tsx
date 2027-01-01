import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { clearRejectedOrder, readRejectedOrders, type RejectedOrder } from '@/data/order-service';

/** Pesanan offline yang ditolak server. Tetap tampil sampai ada yang menandainya selesai. */
export default function RejectedOrders() {
  const [rows, setRows] = useState(readRejectedOrders);
  const [closing, setClosing] = useState<RejectedOrder | null>(null);
  useEffect(() => {
    const refresh = () => setRows(readRejectedOrders());
    window.addEventListener('moora-rejected-orders', refresh);
    return () => window.removeEventListener('moora-rejected-orders', refresh);
  }, []);
  if (!rows.length) return null;
  const label = (r: RejectedOrder) => `${r.order.receipt_number ?? r.order.id} · Rp ${Number(r.order.total).toLocaleString('id-ID')}`;
  return (
    <details role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
      <summary className="cursor-pointer font-semibold"><AlertTriangle className="mr-2 inline size-4" />{rows.length} pesanan belum masuk ke server</summary>
      <ul className="mt-2 divide-y divide-red-200 dark:divide-red-900">
        {rows.map(r => (
          <li key={r.order.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1"><b className="block font-medium">{label(r)}</b><span className="text-xs">{r.error}</span></span>
            <Button variant="outline" size="sm" onClick={() => setClosing(r)}>Sudah ditangani</Button>
          </li>
        ))}
      </ul>
      <AlertDialog open={!!closing} onOpenChange={open => !open && setClosing(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus catatan pesanan ini?</AlertDialogTitle>
            <AlertDialogDescription>{closing && label(closing)} hanya tersimpan di perangkat ini. Lanjutkan hanya bila pesanan sudah dicatat ulang atau memang dibatalkan.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { if (closing) clearRejectedOrder(closing.order.id); setClosing(null); }}>Hapus catatan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </details>
  );
}
