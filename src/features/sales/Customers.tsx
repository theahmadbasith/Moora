import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MessageCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useOrders } from '@/data/use-orders';
import { customersOf, type Customer } from '@/domain/customers';
import { jakartaDate } from '@/domain/dates';
import { addDays, startOf } from '@/domain/report';
import type { Transaction } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { openExternal } from '@/lib/native';
import { rp } from '@/lib/money';

/** Dibatasi supaya halaman tetap ringan saat transaksi sudah banyak. */
const DAYS = 90;
const STEP = 50;
const day = (d: string | Date) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Customers() {
  const since = useMemo(() => startOf(addDays(jakartaDate(), -DAYS)), []);
  const { orders, loading } = useOrders({ since });
  const [text, setText] = useState('');
  const [shown, setShown] = useState(STEP);
  const [open, setOpen] = useState<Customer<Transaction> | null>(null);
  const all = useMemo(() => customersOf<Transaction>(orders), [orders]);
  const word = text.trim().toLowerCase();
  const number = word.replace(/\D/g, '').replace(/^0/, '');
  const list = all.filter(c => !word || c.name.toLowerCase().includes(word) || (!!number && c.phone.includes(number)));
  const spent = all.reduce((n, c) => n + c.spent, 0);
  return (
    <div className="space-y-4 pb-10" aria-busy={loading}>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-4">{[['Pelanggan', all.length], ['Datang lagi', all.filter(c => c.orders.length > 1).length], ['Total belanja', rp(spent)], ['Rata-rata per orang', rp(all.length ? spent / all.length : 0)]].map(([k, v]) => <div key={k} className="bg-card p-4"><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-1 truncate text-xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
      <p className="text-sm text-muted-foreground">Dihitung dari transaksi lunas {DAYS} hari terakhir yang mencantumkan nama atau nomor WhatsApp.</p>
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Cari pelanggan" placeholder="Cari nama atau nomor WhatsApp" className="h-12 bg-card pl-10 text-base" value={text} onChange={e => { setText(e.target.value); setShown(STEP); }} /></div>
      {!list.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">{loading ? 'Memuat pelanggan...' : all.length ? 'Pelanggan tidak ditemukan.' : 'Belum ada pelanggan. Isi nama saat mencatat pesanan agar muncul di sini.'}</p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.slice(0, shown).map(c => (
          <li key={c.key}><button type="button" aria-label={`Lihat ${c.name}`} onClick={() => setOpen(c)} className="flex min-h-[4.5rem] w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent"><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{c.name}</b><span className="text-sm text-muted-foreground">{[c.phone && `+${c.phone}`, `Terakhir ${day(c.last)}`].filter(Boolean).join(', ')}</span></span><span className="text-right"><b className="block tabular-nums">{rp(c.spent)}</b><span className="text-sm text-muted-foreground">{c.orders.length} transaksi</span></span><ChevronRight className="size-4 text-muted-foreground" /></button></li>
        ))}</ul>
      )}
      {list.length > shown && <Button variant="outline" className="h-12 w-full" onClick={() => setShown(n => n + STEP)}>Tampilkan lagi ({list.length - shown})</Button>}
      {open && <Detail customer={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Detail({ customer: c, onClose }: { customer: Customer<Transaction>; onClose: () => void }) {
  const { canView } = usePermissions();
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="flex max-h-[94dvh] max-w-lg flex-col">
        <DialogHeader className="text-left"><DialogTitle>{c.name}</DialogTitle><DialogDescription>{[c.phone && `+${c.phone}`, `${c.orders.length} transaksi`, rp(c.spent)].filter(Boolean).join(', ')}</DialogDescription></DialogHeader>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-y text-sm">{c.orders.map(o => {
          const body = <><span className="min-w-0 flex-1"><b className="block font-medium">{day(o.date)}</b><span className="text-muted-foreground">{[o.receiptNumber, o.outletName].filter(Boolean).join(', ')}</span></span><b className="tabular-nums">{rp(o.total)}</b></>;
          return <li key={String(o.id)}>{canView('history') ? <Link to={`/admin/history?cari=${encodeURIComponent(o.receiptNumber)}&dari=${jakartaDate(o.date)}`} className="flex items-center gap-3 py-3 hover:bg-accent">{body}<ChevronRight className="size-4 text-muted-foreground" /></Link> : <span className="flex items-center gap-3 py-3">{body}</span>}</li>;
        })}</ul>
        {c.phone && <Button className="h-12" onClick={() => void openExternal(`https://wa.me/${c.phone}`)}><MessageCircle />Kirim pesan WhatsApp</Button>}
      </DialogContent>
    </Dialog>
  );
}
