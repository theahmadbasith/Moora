import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Loader2, Pencil, Plus, ScanLine, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import { segment } from '@/components/RangePicker';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { dbDelete, dbInsert, dbUpdate, dbWriteMany, useDbQuery, type PaymentMethod } from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { parseQRIS, validateQRIS } from '@/lib/qris-dinamis';
import { readQrImage } from '@/lib/read-code';
import { cn } from '@/lib/utils';
import MidtransKeyCard from './MidtransKeyCard';

const KINDS = [['tunai', 'Tunai', 'tunai'], ['qris', 'QRIS', 'qris'], ['transfer', 'Transfer', 'transfer'], ['e-wallet', 'E-wallet', 'ewallet'], ['lainnya', 'Lainnya', 'lainnya']] as const;
const BRANDS: Record<string, [string, string][]> = {
  transfer: [['bca', 'BCA'], ['bri', 'BRI'], ['bni', 'BNI'], ['mandiri', 'Mandiri'], ['seabank', 'SeaBank']],
  'e-wallet': [['dana', 'DANA'], ['gopay', 'GoPay'], ['ovo', 'OVO'], ['shopeepay', 'ShopeePay'], ['linkaja', 'LinkAja']],
};
const online = (m: PaymentMethod) => m.category !== 'tunai' && m.provider === 'midtrans';
const icon = (m: PaymentMethod) => `/ico/${(!online(m) && m.iconName) || KINDS.find(k => k[0] === m.category)?.[2] || 'lainnya'}.svg`;
function detail(m: PaymentMethod): string {
  if (online(m)) return 'Lewat Midtrans, lunas otomatis';
  if (m.category === 'qris') return m.qrisString ? 'QRIS toko, nominal terisi otomatis' : 'QRIS toko belum diisi';
  return [m.accountNumber, m.accountName].filter(Boolean).join(', ') || (KINDS.find(k => k[0] === m.category)?.[1] ?? 'Lainnya');
}

export default function PaymentMethodsTab({ hasEditAccess: edit }: { hasEditAccess: boolean }) {
  const raw = useDbQuery<PaymentMethod>('paymentMethods');
  const methods = useMemo(() => [...raw].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)), [raw]);
  const [form, setForm] = useState<PaymentMethod | 'baru' | null>(null);
  const [remove, setRemove] = useState<PaymentMethod | null>(null);
  const move = (from: number, to: number) => {
    const next = [...methods];
    next.splice(to, 0, ...next.splice(from, 1));
    dbWriteMany('paymentMethods', next.map((m, sortOrder) => ({ id: m.id!, data: { sortOrder } }))).catch(e => toast.error((e as Error).message || 'Urutan gagal disimpan.'));
  };
  const drag = useDragOrder(move);
  const drop = async () => {
    try { await dbDelete('paymentMethods', remove!.id!); toast.success('Metode dihapus.'); } catch (e) { toast.error((e as Error).message || 'Metode gagal dihapus.'); }
  };
  return (
    <div className="space-y-4">
      {edit && <Button className="h-12 w-full sm:w-auto" onClick={() => setForm('baru')}><Plus />Tambah metode</Button>}
      {methods.length ? <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{methods.map((m, i) => (
        <li key={String(m.id)} {...drag.item(i)} className={cn('flex flex-wrap items-center gap-3 bg-card p-3.5', TARGET)}>
          {edit && <span {...drag.handle(i)} className={cn(HANDLE, '-mx-1.5')}><GripVertical className="size-5" /></span>}
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-white p-2"><img src={icon(m)} alt="" className="size-full min-h-0 object-contain" /></span>
          <div className="min-w-40 flex-1"><p className="font-semibold">{m.name}</p><p className={cn('text-sm text-muted-foreground', m.category === 'qris' && !online(m) && !m.qrisString && 'font-medium text-destructive')}>{detail(m)}</p></div>
          {edit && <div className="flex"><Button variant="ghost" className="size-11 p-0" aria-label={`Naikkan ${m.name}`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button variant="ghost" className="size-11 p-0" aria-label={`Turunkan ${m.name}`} disabled={i === methods.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button><Button variant="ghost" className="size-11 p-0" aria-label={`Ubah ${m.name}`} onClick={() => setForm(m)}><Pencil /></Button><Button variant="ghost" className="size-11 p-0 text-destructive" aria-label={`Hapus ${m.name}`} onClick={() => setRemove(m)}><Trash2 /></Button></div>}
        </li>
      ))}</ul> : <p className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">Belum ada metode. Kasir hanya menerima tunai sampai ditambahkan.</p>}
      {edit && <MidtransKeyCard />}
      {form && <Form method={form === 'baru' ? null : form} order={methods.length} onClose={() => setForm(null)} />}
      <AlertDialog open={!!remove} onOpenChange={on => !on && setRemove(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus {remove?.name}?</AlertDialogTitle><AlertDialogDescription>Kasir dan pelanggan tidak bisa memilihnya lagi. Transaksi lama tidak berubah.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Kembali</AlertDialogCancel><AlertDialogAction onClick={() => void drop()}>Hapus</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Form({ method: old, order, onClose }: { method: PaymentMethod | null; order: number; onClose: () => void }) {
  const [f, setF] = useState({
    name: old?.name ?? '', category: old?.category ?? 'qris', provider: old && online(old) ? 'midtrans' : 'manual', qrisString: old?.qrisString ?? '',
    bankName: old?.bankName ?? '', iconName: old?.iconName ?? '', accountNumber: old?.accountNumber ?? '', accountName: old?.accountName ?? '',
  });
  const [camera, setCamera] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF(was => ({ ...was, ...part }));
  const brands = BRANDS[f.category];
  const manual = f.provider === 'manual';
  const needsQris = f.category === 'qris' && manual;
  const qris = f.qrisString.trim();
  const problem = qris ? validateQRIS(qris).errors[0] : undefined;
  const merchant = qris && !problem ? parseQRIS(qris).merchantName : '';

  const upload = async (file?: File) => {
    if (!file) return;
    const code = await readQrImage(file).catch(() => null);
    if (code) set({ qrisString: code }); else toast.error('Kode QR tidak terbaca.', { description: 'Pakai gambar yang lebih terang dan tidak miring.' });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsQris && (!qris || problem)) return void toast.error(problem ?? 'Pindai atau unggah QRIS tokonya dulu.');
    // Isian jenis lain dikosongkan supaya tidak muncul di struk.
    const own = !!brands && manual;
    const data = {
      name: f.name.trim(), category: f.category, provider: f.category === 'qris' || brands ? f.provider : 'manual', qrisString: needsQris ? qris : null,
      bankName: own ? f.bankName || null : null, iconName: own ? f.iconName || null : null, accountNumber: own ? f.accountNumber.trim() || null : null, accountName: own ? f.accountName.trim() || null : null,
    };
    setBusy(true);
    try {
      await (old ? dbUpdate('paymentMethods', old.id!, data) : dbInsert('paymentMethods', { ...data, sortOrder: order, isDefault: false, createdAt: new Date().toISOString() }));
      toast.success('Metode disimpan.');
      onClose();
    } catch (err) { toast.error((err as Error).message || 'Metode gagal disimpan.'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto">
        <DialogHeader className="text-left"><DialogTitle>{old ? `Ubah ${old.name}` : 'Tambah metode pembayaran'}</DialogTitle><DialogDescription>Muncul di kasir dan self order.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="space-y-4 text-sm">
          <div role="group" aria-label="Jenis" className="grid grid-cols-5 gap-1.5">{KINDS.map(([id, label, img]) => <button key={id} type="button" aria-pressed={f.category === id} onClick={() => set({ category: id, name: f.name && !KINDS.some(k => k[1] === f.name) ? f.name : label, iconName: '', bankName: '' })} className={cn('flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-medium', f.category === id && 'border-primary bg-primary/5 ring-2 ring-primary')}><span className="block h-8 w-full rounded bg-white p-1"><img src={`/ico/${img}.svg`} alt="" className="size-full object-contain" /></span>{label}</button>)}</div>
          {(f.category === 'qris' || brands) && <div><div role="group" aria-label="Cara diterima" className="grid grid-cols-2 rounded-xl border p-1">{[['manual', 'Langsung ke toko'], ['midtrans', 'Lewat Midtrans']].map(([id, label]) => <button key={id} type="button" aria-pressed={f.provider === id} onClick={() => set({ provider: id })} className={cn(segment(f.provider === id), 'px-2')}>{label}</button>)}</div>
            <p className="mt-1.5 text-muted-foreground">{manual ? 'Tanpa biaya. Kasir memeriksa uang masuk sebelum menekan lunas.' : 'Lunas otomatis. Biaya Midtrans ditambahkan ke tagihan pelanggan.'}</p></div>}
          {brands && manual && <div role="group" aria-label="Merek" className="grid grid-cols-5 gap-1.5">{brands.map(([id, label]) => <button key={id} type="button" aria-label={label} aria-pressed={f.iconName === id} onClick={() => set({ iconName: id, bankName: label, name: f.category === 'transfer' ? `Transfer ${label}` : label })} className={cn('h-14 rounded-xl border bg-white p-2', f.iconName === id && 'border-primary ring-2 ring-primary')}><img src={`/ico/${id}.svg`} alt="" className="size-full object-contain" /></button>)}</div>}
          <label className="block font-medium">Nama<Input required maxLength={40} className="mt-1.5 h-12 text-base" value={f.name} onChange={e => set({ name: e.target.value })} /></label>
          {brands && manual && <div className="grid grid-cols-2 gap-3"><label className="font-medium">{f.category === 'transfer' ? 'Nomor rekening' : 'Nomor HP'}<Input inputMode="numeric" className="mt-1.5 h-12 text-base" value={f.accountNumber} onChange={e => set({ accountNumber: e.target.value })} /></label><label className="font-medium">Atas nama<Input className="mt-1.5 h-12 text-base" value={f.accountName} onChange={e => set({ accountName: e.target.value })} /></label></div>}
          {needsQris && <div aria-label="QRIS toko" role="group" className={cn('space-y-2 rounded-xl border p-3', dropping && 'border-dashed border-primary bg-primary/5')}
            onDragOver={e => { e.preventDefault(); setDropping(true); }} onDragLeave={() => setDropping(false)} onDrop={e => { e.preventDefault(); setDropping(false); void upload(e.dataTransfer.files[0]); }}>
            <p className="font-medium">QRIS toko</p>
            {merchant ? <p className="rounded-lg bg-emerald-100 p-2.5 text-emerald-950">Terbaca atas nama <b>{merchant}</b></p> : <p className={cn('text-muted-foreground', problem && 'text-destructive')}>{problem ?? 'Pindai QRIS statis yang ditempel di toko, atau seret gambarnya ke sini. Nominal diisi otomatis tiap transaksi.'}</p>}
            <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="h-12" onClick={() => setCamera(true)}><ScanLine />Pindai</Button><Button type="button" variant="outline" className="h-12" asChild><label className="cursor-pointer"><Upload />Unggah gambar<input type="file" accept="image/*" aria-label="Gambar QRIS" className="sr-only" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label></Button></div>
            <details><summary className="cursor-pointer text-muted-foreground">Isi kodenya sendiri</summary><Input aria-label="Kode QRIS" className="mt-2 h-11 font-mono" value={f.qrisString} onChange={e => set({ qrisString: e.target.value })} /></details>
          </div>}
          <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Simpan</Button>
        </form>
        <CodeScanner kind="qr" open={camera} onClose={() => setCamera(false)} onScan={code => set({ qrisString: code })} />
      </DialogContent>
    </Dialog>
  );
}
