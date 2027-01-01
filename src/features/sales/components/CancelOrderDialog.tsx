import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const REASONS = ['Pelanggan batal', 'Salah input', 'Menu habis', 'Pesanan ganda'];

/** Pembatalan selalu beralasan, karena tercatat di laporan dan mengembalikan stok. */
export default function CancelOrderDialog({ order, onConfirm, onClose }: { order: Transaction; onConfirm: (reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const received = order.status === 'lunas' ? order.total : Number(order.paymentAmount) || 0;
  const confirm = async () => { setBusy(true); try { await onConfirm(reason.trim()); } finally { setBusy(false); } };
  return (
    <Dialog open onOpenChange={open => !open && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left"><DialogTitle>Batalkan {order.queueNumber ?? order.receiptNumber}?</DialogTitle><DialogDescription>Stok dikembalikan dan pembatalan tercatat di laporan. Ini tidak bisa diurungkan.</DialogDescription></DialogHeader>
        {received > 0 && <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">Pelanggan sudah membayar {rp(received)}. Kembalikan uangnya.</p>}
        <div className="grid grid-cols-2 gap-2">{REASONS.map(r => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={cn('h-11 rounded-lg border px-3 text-sm font-medium', reason === r ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}>{r}</button>)}</div>
        <div className="space-y-2"><Label htmlFor="alasan-batal">Alasan</Label><Input id="alasan-batal" className="h-12 text-base" maxLength={120} value={reason} onChange={e => setReason(e.target.value)} /></div>
        <div className="flex gap-2"><Button variant="outline" className="h-12 flex-1" disabled={busy} onClick={onClose}>Tidak jadi</Button><Button variant="destructive" className="h-12 flex-1" disabled={busy || !reason.trim()} onClick={() => void confirm()}>Batalkan pesanan</Button></div>
      </DialogContent>
    </Dialog>
  );
}
