import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/firebase';
import { fromDb, toDb, useDbQuery, type Outlet, type PaymentMethod } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useOutletScope } from '@/data/scope';
import { useOrders } from '@/data/use-orders';
import { isCashMethod } from '@/data/payment-methods';
import { expectedCash, type Sale } from '@/domain/sales';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface Shift { id: string; outletId: string; outletName: string; status: 'open' | 'closed'; openedAt: string; openedBy: string; openingCash: number; closedAt?: string; closedBy?: string; expectedCash?: number; countedCash?: number; notes?: string }
const rp = (n: number) => `${n < 0 ? '-' : ''}Rp ${Math.abs(n).toLocaleString('id-ID')}`;
const when = (v?: string) => (v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
const number = (v: string) => Number(v.replace(/\D/g, ''));

export default function Shifts() {
  const { canEdit, authData } = usePermissions();
  const locked = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const [chosen, setChosen] = useState(() => localStorage.getItem('moora_active_outlet_id') || '');
  const outletId = locked ?? (chosen || String(outlets[0]?.id ?? ''));
  const outlet = outlets.find(o => String(o.id) === outletId);
  const [shifts, setShifts] = useState<Shift[] | null>(null);
  const [cash, setCash] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!outletId) return;
    setShifts(null);
    return onSnapshot(query(collection(db, 'shifts'), where('outlet_id', '==', outletId)),
      s => setShifts(s.docs.map(d => ({ ...(fromDb(d.data()) as Shift), id: d.id })).sort((a, b) => b.openedAt.localeCompare(a.openedAt))),
      () => toast.error('Riwayat shift gagal dimuat.'));
  }, [outletId]);

  const open = shifts?.find(s => s.status === 'open');
  const since = useMemo(() => new Date(open?.openedAt ?? new Date().setHours(0, 0, 0, 0)), [open?.openedAt]);
  const { orders, loading } = useOrders({ since, outletId: outletId || '-' });
  const expected = useMemo(() => {
    if (!open) return 0;
    const byId = new Map(methods.map(m => [String(m.id), m]));
    return expectedCash(open.openingCash, orders as unknown as Sale[], open.openedAt, undefined, id => isCashMethod(byId.get(id)));
  }, [open, orders, methods]);
  const difference = number(cash) - expected;

  const submit = async () => {
    if (!cash) { toast.error(open ? 'Hitung uang di laci lalu isi jumlahnya.' : 'Isi modal awal. Isi 0 bila tidak ada.'); return; }
    if (open && difference !== 0 && !notes.trim()) { toast.error('Uang selisih. Tulis alasannya di catatan.'); return; }
    setBusy(true);
    const by = authData.name || authData.username || '-';
    const now = new Date().toISOString();
    const write = open
      ? updateDoc(doc(db, 'shifts', open.id), toDb({ status: 'closed', closedAt: now, closedBy: by, expectedCash: expected, countedCash: number(cash), notes: notes.trim() }))
      : setDoc(doc(db, 'shifts', crypto.randomUUID()), toDb({ outletId, outletName: outlet?.name ?? '', status: 'open', openedAt: now, openedBy: by, openingCash: number(cash) }));
    // Saat offline, penulisan sudah aman di perangkat walau konfirmasi server belum datang.
    setCash(''); setNotes('');
    write.catch(() => toast.error('Shift ditolak server. Coba lagi atau hubungi admin.'));
    await Promise.race([write.catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    setBusy(false);
  };

  return (
    <div className="space-y-4 pb-24 max-w-4xl">
      {!locked && (
        <Select value={outletId} onValueChange={setChosen}><SelectTrigger className="h-11 sm:w-72 bg-card" aria-label="Outlet"><SelectValue placeholder="Pilih outlet" /></SelectTrigger>
          <SelectContent>{outlets.map(o => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}</SelectContent></Select>
      )}
      {!shifts && outletId && <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>}
      {shifts && canEdit('shifts') && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-3"><Clock className="size-5 text-primary" /><div><h2 className="font-semibold">{open ? 'Tutup shift' : 'Buka shift'}</h2>
            <p className="text-xs text-muted-foreground">{open ? `Dibuka ${open.openedBy}, ${when(open.openedAt)}` : 'Catat uang modal di laci sebelum mulai berjualan.'}</p></div></div>
          {open && <dl className="grid grid-cols-2 gap-3 text-sm"><div className="rounded-xl bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">Modal awal</dt><dd className="font-semibold">{rp(open.openingCash)}</dd></div>
            <div className="rounded-xl bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">Uang tunai seharusnya</dt><dd className="font-semibold">{loading ? '...' : rp(expected)}</dd></div></dl>}
          <div className="space-y-1.5"><Label htmlFor="shift-cash">{open ? 'Uang tunai di laci' : 'Modal awal'}</Label>
            <Input id="shift-cash" inputMode="numeric" className="h-12 text-lg" placeholder="0" value={cash && number(cash).toLocaleString('id-ID')} onChange={e => setCash(e.target.value.replace(/\D/g, ''))} /></div>
          {open && cash && !loading && <p role="status" className={cn('text-sm font-medium', difference === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>{difference === 0 ? 'Uang pas.' : difference > 0 ? `Lebih ${rp(difference)}` : `Kurang ${rp(-difference)}`}</p>}
          {open && <div className="space-y-1.5"><Label htmlFor="shift-notes">Catatan</Label><Textarea id="shift-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} /></div>}
          <Button className="h-12 w-full sm:w-auto sm:px-8" onClick={submit} disabled={busy || (!!open && loading)}>{open ? 'Tutup shift' : 'Buka shift'}</Button>
        </section>
      )}
      {shifts && (
        <section className="rounded-2xl border bg-card shadow-sm"><h2 className="p-4 pb-2 font-semibold text-sm">Riwayat shift</h2>
          <ul className="divide-y">{shifts.filter(s => s.status === 'closed').slice(0, 30).map(s => { const d = (s.countedCash ?? 0) - (s.expectedCash ?? 0); return (
            <li key={s.id} className="p-4 flex justify-between gap-3 text-sm"><div><p className="font-medium">{when(s.openedAt)} sampai {when(s.closedAt)}</p><p className="text-xs text-muted-foreground">{s.openedBy} / {s.closedBy}{s.notes && ` · ${s.notes}`}</p></div>
              <div className="text-right shrink-0"><p className="font-semibold tabular-nums">{rp(s.countedCash ?? 0)}</p><p className={cn('text-xs', d === 0 ? 'text-muted-foreground' : 'text-red-700 dark:text-red-400')}>{d === 0 ? 'Pas' : `Selisih ${rp(d)}`}</p></div></li>); })}
            {!shifts.some(s => s.status === 'closed') && <li className="p-8 text-center text-sm text-muted-foreground">Belum ada shift yang ditutup.</li>}</ul></section>
      )}
    </div>
  );
}
