import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, CircleDollarSign, FileText, Loader2, Minus, Plus, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useOutletScope } from '@/data/scope';
import { countCash, DENOMINATIONS, type ShiftSummary } from '@/domain/shift';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import MoneyInput from './shift/MoneyInput';
import { CashMoveDialog, OpenShiftDialog } from './shift/ShiftDialogs';
import ShiftReport from './shift/ShiftReport';
import { useShiftActions, useShifts, useShiftSummary, type Shift } from './shift/use-shift';

const when = (v?: string) => (v ? new Date(v).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-');
const gapText = (n: number) => (n === 0 ? 'Uang pas' : n > 0 ? `Lebih ${rp(n)}` : `Kurang ${rp(-n)}`);
const gapColor = (n: number) => (n === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400');

export default function Shifts() {
  const locked = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets').filter(o => o.isActive !== false);
  const sent = (useLocation().state as { outletId?: string } | null)?.outletId;
  const [chosen, setChosen] = useState(() => sent ?? localStorage.getItem('moora_active_outlet_id') ?? '');
  const outlet = outlets.find(o => String(o.id) === (locked ?? chosen)) ?? (locked ? undefined : outlets[0]);
  return (
    <div className="space-y-4 pb-24">
      {!locked && outlets.length > 1 && (
        <Select value={outlet ? String(outlet.id) : ''} onValueChange={setChosen}><SelectTrigger className="h-11 bg-card sm:w-72" aria-label="Outlet"><SelectValue placeholder="Pilih outlet" /></SelectTrigger>
          <SelectContent>{outlets.map(o => <SelectItem key={o.id} value={String(o.id)} className="py-2.5">{o.name}</SelectItem>)}</SelectContent></Select>
      )}
      {outlet && <OutletShifts key={outlet.id} outlet={{ id: String(outlet.id), name: outlet.name }} />}
    </div>
  );
}

function OutletShifts({ outlet }: { outlet: { id: string; name: string } }) {
  const { shifts, open, loading } = useShifts(outlet.id);
  const { canManage } = useShiftActions();
  const [opening, setOpening] = useState(false);
  const [report, setReport] = useState<Shift | null>(null);
  const [limit, setLimit] = useState(20);
  const closed = shifts.filter(s => s.status === 'closed');
  if (loading) return <div role="status" aria-label="Memuat shift" className="grid place-items-center py-24"><Loader2 className="size-7 animate-spin text-muted-foreground" /></div>;
  return (
    <>
      {open ? <RunningShift key={open.id} shift={open} onClosed={setReport} /> : canManage && (
        <section className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center">
          <Wallet className="size-9 shrink-0 text-primary" />
          <div className="flex-1"><h2 className="text-lg font-semibold">Shift belum dibuka</h2><p className="text-sm text-muted-foreground">Penjualan tetap tersimpan, tetapi uang laci baru bisa dicocokkan setelah shift dibuka.</p></div>
          <Button className="h-12 px-6 max-sm:w-full" onClick={() => setOpening(true)}>Buka shift</Button>
        </section>
      )}
      <section className="overflow-hidden rounded-2xl border bg-card">
        <h2 className="border-b p-4 font-semibold">Riwayat shift</h2>
        <ul className="divide-y">
          {closed.slice(0, limit).map(s => {
            const gap = (s.countedCash ?? 0) - (s.expectedCash ?? 0);
            return (
              <li key={s.id}><button type="button" className="flex min-h-16 w-full items-center gap-4 p-4 text-left hover:bg-accent disabled:cursor-default" disabled={!s.summary} onClick={() => setReport(s)}>
                <span className="min-w-0 flex-1"><b className="block text-sm">{when(s.openedAt)} sampai {when(s.closedAt)}</b><span className="block truncate text-sm text-muted-foreground">{s.openedBy === s.closedBy ? s.openedBy : `${s.openedBy}, ditutup ${s.closedBy}`}{s.notes && `. ${s.notes}`}</span></span>
                <span className="shrink-0 text-right text-sm"><b className="block tabular-nums">{rp(s.summary?.sales ?? s.countedCash)}</b><span className={gapColor(gap)}>{gapText(gap)}</span></span>
                {s.summary && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
              </button></li>
            );
          })}
          {!closed.length && <li className="p-10 text-center text-sm text-muted-foreground">Belum ada shift yang ditutup.</li>}
        </ul>
        {closed.length > limit && <Button variant="ghost" className="h-12 w-full rounded-none border-t" onClick={() => setLimit(limit + 20)}>Tampilkan lagi</Button>}
      </section>
      {opening && <OpenShiftDialog outlet={outlet} lastCash={closed[0]?.countedCash} onClose={() => setOpening(false)} />}
      {report?.summary && <ShiftReport shift={report} summary={report.summary} onClose={() => setReport(null)} />}
    </>
  );
}

function RunningShift({ shift, onClosed }: { shift: Shift; onClosed: (shift: Shift) => void }) {
  const { summary: s, loading } = useShiftSummary(shift);
  const { canManage } = useShiftActions();
  const [dialog, setDialog] = useState<'kas' | 'laporan' | null>(null);
  const tiles = [['Penjualan', rp(s.sales), `${s.count} transaksi`], ['Tunai', rp(s.cashSales), `Modal awal ${rp(shift.openingCash)}`], ['Kas kecil', rp(s.cashIn - s.cashOut), `Masuk ${rp(s.cashIn)}, keluar ${rp(s.cashOut)}`], ['Uang di laci', rp(s.expected), 'Seharusnya menurut sistem']];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_25rem]">
      <div className="space-y-4">
        <section className="rounded-2xl border bg-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto"><h2 className="text-lg font-semibold">Shift berjalan</h2><p className="text-sm text-muted-foreground">Dibuka {shift.openedBy}, {when(shift.openedAt)}</p></div>
            {canManage && <Button variant="outline" className="h-11" onClick={() => setDialog('kas')}><CircleDollarSign />Kas kecil</Button>}
            <Button variant="outline" className="h-11" disabled={loading} onClick={() => setDialog('laporan')}><FileText />Laporan</Button>
          </div>
          <dl className={cn('mt-4 grid grid-cols-2 gap-3', loading && 'animate-pulse')}>{tiles.map(([k, v, note]) => <div key={k} className="rounded-xl bg-muted p-3.5"><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-0.5 text-xl font-bold tabular-nums">{loading ? '...' : v}</dd><p className="mt-0.5 text-xs text-muted-foreground">{note}</p></div>)}</dl>
        </section>
        {s.methods.length > 0 && <section className="rounded-2xl border bg-card p-5"><h3 className="mb-2 font-semibold">Uang diterima per metode</h3><ul className="divide-y text-sm">{s.methods.map(m => <li key={m.id} className="flex justify-between py-2.5"><span>{m.name} <span className="text-muted-foreground">{m.count} kali</span></span><b className="tabular-nums">{rp(m.amount)}</b></li>)}</ul></section>}
        {!!shift.cashMoves?.length && <section className="rounded-2xl border bg-card p-5"><h3 className="mb-2 font-semibold">Kas kecil</h3><ul className="divide-y text-sm">{shift.cashMoves.map(m => <li key={m.id} className="flex items-center gap-3 py-2.5">{m.type === 'out' ? <ArrowUpRight className="size-4 text-red-700 dark:text-red-400" /> : <ArrowDownLeft className="size-4 text-emerald-700 dark:text-emerald-400" />}<span className="min-w-0 flex-1"><span className="block truncate">{m.note}</span><span className="text-xs text-muted-foreground">{when(m.at)}, {m.by}</span></span><b className="tabular-nums">{m.type === 'out' && '-'}{rp(m.amount)}</b></li>)}</ul></section>}
      </div>
      {canManage && <CloseShift shift={shift} summary={s} loading={loading} onClosed={onClosed} />}
      {dialog === 'kas' && <CashMoveDialog shift={shift} onClose={() => setDialog(null)} />}
      {dialog === 'laporan' && <ShiftReport shift={shift} summary={s} onClose={() => setDialog(null)} />}
    </div>
  );
}

function CloseShift({ shift, summary, loading, onClosed }: { shift: Shift; summary: ShiftSummary; loading: boolean; onClosed: (shift: Shift) => void }) {
  const { close, busy } = useShiftActions();
  const [byPiece, setByPiece] = useState(true);
  const [pieces, setPieces] = useState<Record<number, number>>({});
  const [typed, setTyped] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const touched = byPiece ? Object.values(pieces).some(Boolean) : typed !== null;
  const counted = byPiece ? countCash(pieces) : typed ?? 0;
  const gap = counted - summary.expected;
  const setPiece = (d: number, n: number) => setPieces({ ...pieces, [d]: Math.min(9999, Math.max(0, n)) });
  const submit = async () => {
    if (!touched && summary.expected !== 0) { toast.error('Hitung dulu uang di laci.'); return; }
    if (gap !== 0 && !notes.trim()) { toast.error('Uang selisih. Tulis sebabnya di catatan.'); return; }
    const cashCount = byPiece ? Object.fromEntries(Object.entries(pieces).filter(([, n]) => n > 0)) : {};
    const done = await close(shift, summary, counted, cashCount, notes.trim());
    if (done) { toast.success('Shift ditutup.'); onClosed(done); }
  };
  return (
    <section aria-label="Tutup shift" className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Tutup shift</h2>
        <button type="button" className="min-h-11 text-sm font-medium text-primary" onClick={() => setByPiece(!byPiece)}>{byPiece ? 'Isi jumlah saja' : 'Hitung per pecahan'}</button></div>
      {byPiece ? (
        <ul className="divide-y rounded-xl border">
          {DENOMINATIONS.map(d => (
            <li key={d} className="flex items-center gap-1 py-0.5 pl-3.5 pr-1 text-sm">
              <span className="w-16 font-semibold tabular-nums">{d.toLocaleString('id-ID')}</span>
              <button type="button" aria-label={`Kurangi ${d}`} disabled={!pieces[d]} onClick={() => setPiece(d, (pieces[d] || 0) - 1)} className="grid h-11 w-10 place-items-center disabled:opacity-30"><Minus className="size-4" /></button>
              <input aria-label={`Jumlah lembar ${d}`} inputMode="numeric" placeholder="0" value={pieces[d] || ''} onChange={e => setPiece(d, digits(e.target.value))} className="h-10 w-12 rounded-md border bg-transparent text-center font-semibold tabular-nums" />
              <button type="button" aria-label={`Tambah ${d}`} onClick={() => setPiece(d, (pieces[d] || 0) + 1)} className="grid h-11 w-10 place-items-center text-primary"><Plus className="size-4" /></button>
              <span className="ml-auto pr-2 tabular-nums text-muted-foreground">{pieces[d] ? (d * pieces[d]).toLocaleString('id-ID') : ''}</span>
            </li>
          ))}
        </ul>
      ) : <MoneyInput id="uang-laci" label="Uang di laci" value={typed} onChange={setTyped} />}
      <dl className="space-y-1.5 rounded-xl bg-muted p-4 text-sm">
        <div className="flex justify-between"><dt>Seharusnya</dt><dd className="font-semibold tabular-nums">{loading ? '...' : rp(summary.expected)}</dd></div>
        <div className="flex justify-between"><dt>Dihitung</dt><dd className="font-semibold tabular-nums">{rp(counted)}</dd></div>
        {touched && !loading && <div role="status" className={cn('flex justify-between border-t pt-2 text-base font-bold', gapColor(gap))}><dt>Selisih</dt><dd>{gapText(gap)}</dd></div>}
      </dl>
      {summary.unpaid > 0 && <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">{summary.unpaid} pesanan belum lunas ({rp(summary.unpaidTotal)}). Pesanan itu tetap terbuka untuk shift berikutnya.</p>}
      <div className="space-y-2"><Label htmlFor="catatan-shift">Catatan{gap !== 0 && touched && ', wajib karena ada selisih'}</Label><Textarea id="catatan-shift" rows={2} maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} /></div>
      <Button className="h-14 w-full text-base" disabled={busy || loading} onClick={() => void submit()}>{busy && <Loader2 className="animate-spin" />}Tutup shift</Button>
    </section>
  );
}
