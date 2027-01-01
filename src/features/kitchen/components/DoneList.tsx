import { useState } from 'react';
import { Printer, RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectBox } from '@/components/ui/select-box';
import { channelName } from '@/domain/channels';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { formatReceiptTable } from '@/lib/utils';

interface Row extends Transaction { kitchenAt?: string }
const SELECT = 'h-12 max-w-full rounded-xl border bg-card px-3 text-sm';
const clock = (v?: string | Date) => (v ? new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-');

/** Pesanan yang selesai hari ini. Yang terlanjur ditandai bisa dikembalikan. */
export default function DoneList({ orders, items, onPrint, onUndo }: { orders: Row[]; items: TransactionItemRecord[]; onPrint: (o: Transaction) => void; onUndo: (o: Transaction) => void }) {
  const [text, setText] = useState('');
  const [hour, setHour] = useState('');
  const [table, setTable] = useState('');
  const word = text.trim().toLowerCase();
  const itemsOf = (o: Row) => items.filter(i => String(i.transactionId) === String(o.id));
  const hourOf = (o: Row) => clock(o.date).slice(0, 2);
  const placeOf = (o: Row) => channelName(o.channel) ?? formatReceiptTable(o.tableNumber);
  const choices = (of: (o: Row) => string) => [...new Set(orders.map(of))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  const list = orders.filter(o => (!hour || hourOf(o) === hour) && (!table || placeOf(o) === table)).filter(o => !word || [o.queueNumber, o.customerName, o.receiptNumber, formatReceiptTable(o.tableNumber), ...itemsOf(o).map(i => i.productName)].some(v => v?.toLowerCase().includes(word)));
  const waits = orders.filter(o => o.kitchenAt).map(o => (new Date(o.kitchenAt!).getTime() - new Date(o.date).getTime()) / 60_000).filter(m => m >= 0);
  const portions = items.filter(i => orders.some(o => String(o.id) === String(i.transactionId))).reduce((n, i) => n + i.quantity, 0);
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      <dl className="grid grid-cols-3 gap-3 text-center">{[['Pesanan', orders.length], ['Porsi', portions], ['Rata-rata selesai', waits.length ? `${Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)} mnt` : '-']].map(([k, v]) => <div key={k} className="rounded-2xl border bg-card p-4"><dd className="text-2xl font-semibold tabular-nums">{v}</dd><dt className="text-sm text-muted-foreground">{k}</dt></div>)}</dl>
      <div className="flex flex-wrap gap-2"><div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Cari pesanan selesai" placeholder="Cari nomor, nama, meja, atau menu" className="h-12 bg-card pl-10 text-base" value={text} onChange={e => setText(e.target.value)} /></div>
        <SelectBox label="Jam masuk" className="min-w-0 sm:w-48" value={hour} onChange={value => setHour(value)} options={[{ value: '', label: 'Semua jam' }, ...choices(hourOf).map(h => ({ value: h, label: `Jam ${h}.00 - ${h}.59` }))]} />
        <SelectBox label="Meja atau tempat" className="min-w-0 sm:w-48" value={table} onChange={value => setTable(value)} options={[{ value: '', label: 'Semua meja' }, ...choices(placeOf).map(p => ({ value: p, label: p }))]} />
      </div>
      {!list.length ? <p className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">{orders.length ? 'Pesanan tidak ditemukan.' : 'Belum ada pesanan selesai hari ini.'}</p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.map(o => (
          <li key={o.id} className="flex flex-wrap items-center gap-3 p-3.5">
            <b className="w-16 text-xl tabular-nums">{o.queueNumber ?? o.receiptNumber.slice(-4)}</b>
            <div className="min-w-48 flex-1 text-sm"><p className="font-semibold">{[placeOf(o), o.customerName].filter(Boolean).join(', ')}</p><p className="text-muted-foreground">{itemsOf(o).map(i => `${i.quantity} ${i.productName}`).join(', ')}</p></div>
            <span className="text-sm tabular-nums text-muted-foreground">{clock(o.date)} sampai {clock(o.kitchenAt)}</span>
            <Button variant="outline" className="h-11 w-11 p-0" aria-label={`Cetak tiket ${o.queueNumber ?? o.receiptNumber}`} onClick={() => onPrint(o)}><Printer /></Button>
            <Button variant="outline" className="h-11" onClick={() => onUndo(o)}><RotateCcw />Kembalikan</Button>
          </li>
        ))}</ul>
      )}
    </div>
  );
}
