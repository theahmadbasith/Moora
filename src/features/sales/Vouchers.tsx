import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { segment } from '@/components/RangePicker';
import { voucherExpired, voucherUntil } from '@/domain/cart';
import { jakartaDate } from '@/domain/dates';
import { dbDelete, dbInsert, dbUpdate, useDbQuery, type Product, type Voucher } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';

const worth = (v: Voucher) => (v.type === 'percentage' ? `${v.value}%` : rp(v.value));
function state(v: Voucher) {
  if (!v.isActive) return { label: 'Dimatikan', tone: 'bg-muted text-muted-foreground' };
  return voucherExpired(v) ? { label: 'Kedaluwarsa', tone: 'bg-red-100 text-red-950' } : { label: 'Berlaku', tone: 'bg-emerald-100 text-emerald-950' };
}
const until = (v: Voucher) => { const d = voucherUntil(v); return d ? `Sampai ${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Tanpa batas waktu'; };

export default function Vouchers() {
  const { canEdit } = usePermissions();
  const edit = canEdit('marketing');
  const vouchers = useDbQuery<Voucher>('vouchers');
  const [form, setForm] = useState<Voucher | 'baru' | null>(null);
  const [remove, setRemove] = useState<Voucher | null>(null);
  const drop = async () => {
    try { await dbDelete('vouchers', remove!.id!); toast.success('Voucher dihapus.'); } catch (e) { toast.error((e as Error).message || 'Voucher gagal dihapus.'); }
  };
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Kode potongan harga untuk kasir dan self order.</p>{edit && <Button className="h-12" onClick={() => setForm('baru')}><Plus />Buat voucher</Button>}</div>
      {!vouchers.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">Belum ada voucher.</p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{vouchers.map(v => {
          const s = state(v);
          return <li key={String(v.id)} className="flex flex-wrap items-center gap-3 p-4"><b className="w-28 text-xl tabular-nums">{worth(v)}</b><div className="min-w-48 flex-1"><p className="flex items-center gap-2 font-semibold">{v.code}<span className={cn('rounded-full px-2.5 py-0.5 text-xs', s.tone)}>{s.label}</span></p><p className="text-sm text-muted-foreground">{until(v)}, {v.applicableProductIds?.length ? `${v.applicableProductIds.length} menu tertentu` : 'semua menu'}{v.showInCustomerApp && ', tampil di self order'}</p></div>
            {edit && <div className="flex gap-2"><Button variant="outline" className="size-11 p-0" aria-label={`Ubah ${v.code}`} onClick={() => setForm(v)}><Pencil /></Button><Button variant="outline" className="size-11 p-0 text-destructive" aria-label={`Hapus ${v.code}`} onClick={() => setRemove(v)}><Trash2 /></Button></div>}</li>;
        })}</ul>
      )}
      {form && <Form voucher={form === 'baru' ? null : form} codes={vouchers.filter(v => form === 'baru' || v.id !== form.id).map(v => v.code)} onClose={() => setForm(null)} />}
      <AlertDialog open={!!remove} onOpenChange={on => !on && setRemove(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus voucher {remove?.code}?</AlertDialogTitle><AlertDialogDescription>Kode ini tidak bisa dipakai lagi. Transaksi yang sudah memakainya tidak berubah.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Kembali</AlertDialogCancel><AlertDialogAction onClick={() => void drop()}>Hapus</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Form({ voucher, codes, onClose }: { voucher: Voucher | null; codes: string[]; onClose: () => void }) {
  const products = useDbQuery<Product>('products');
  const [code, setCode] = useState(voucher?.code ?? '');
  const [type, setType] = useState(voucher?.type === 'nominal' ? 'nominal' : 'percentage');
  const [value, setValue] = useState(voucher ? String(voucher.value) : '');
  const last = voucher && voucherUntil(voucher);
  const [end, setEnd] = useState(last ? jakartaDate(last) : '');
  const [active, setActive] = useState(voucher?.isActive ?? true);
  const [ids, setIds] = useState<string[]>((voucher?.applicableProductIds ?? []).map(String));
  const [shown, setShown] = useState(voucher?.showInCustomerApp === true);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    const amount = digits(value);
    if (codes.some(c => c.toUpperCase() === clean)) return void toast.error(`Kode ${clean} sudah dipakai voucher lain.`);
    if (!amount || (type === 'percentage' && amount > 100)) return void toast.error(type === 'percentage' ? 'Potongan harus 1 sampai 100 persen.' : 'Isi nilai potongannya.');
    const data = { code: clean, type, value: amount, isActive: active, showInCustomerApp: shown, applicableProductIds: ids, validUntil: end ? `${end}T23:59:59+07:00` : null, updatedAt: new Date().toISOString() };
    setBusy(true);
    try {
      await (voucher ? dbUpdate('vouchers', voucher.id!, data) : dbInsert('vouchers', { ...data, createdAt: data.updatedAt } as Voucher));
      toast.success('Voucher disimpan.');
      onClose();
    } catch (err) { toast.error((err as Error).message || 'Voucher gagal disimpan.'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={on => !on && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto">
        <DialogHeader className="text-left"><DialogTitle>{voucher ? `Ubah ${voucher.code}` : 'Buat voucher'}</DialogTitle><DialogDescription>Pelanggan atau kasir mengetik kode ini saat membayar.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="space-y-4 text-sm">
          <label className="block font-medium">Kode<Input required maxLength={20} pattern="[A-Za-z0-9\-]+" title="Huruf, angka, dan tanda hubung" className="mt-1.5 h-12 text-base uppercase" value={code} onChange={e => setCode(e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-3"><div role="group" aria-label="Jenis potongan" className="grid grid-cols-2 self-end rounded-xl border p-1">{[['percentage', 'Persen'], ['nominal', 'Rupiah']].map(([k, label]) => <button key={k} type="button" aria-pressed={type === k} className={cn(segment(type === k), 'px-2')} onClick={() => setType(k)}>{label}</button>)}</div>
            <label className="font-medium">Potongan<Input required inputMode="numeric" className="mt-1.5 h-12 text-base" value={value ? digits(value).toLocaleString('id-ID') : ''} onChange={e => setValue(e.target.value)} /></label></div>
          <label className="block font-medium">Berlaku sampai<Input type="date" className="mt-1.5 h-12 text-base" value={end} onChange={e => setEnd(e.target.value)} /><span className="mt-1 block font-normal text-muted-foreground">Kosongkan bila tanpa batas waktu.</span></label>
          <fieldset><legend className="font-medium">Menu yang mendapat potongan</legend><p className="text-muted-foreground">{ids.length ? `${ids.length} menu dipilih` : 'Semua menu. Centang bila hanya untuk menu tertentu.'}</p>
            <div className="mt-2 max-h-52 divide-y overflow-y-auto rounded-xl border">{products.map(p => <label key={String(p.id)} className="flex min-h-11 items-center gap-3 px-3"><input type="checkbox" className="size-5 accent-primary" checked={ids.includes(String(p.id))} onChange={e => setIds(e.target.checked ? [...ids, String(p.id)] : ids.filter(i => i !== String(p.id)))} /><span className="flex-1">{p.name}</span><span className="tabular-nums text-muted-foreground">{rp(p.price)}</span></label>)}</div></fieldset>
          <label className="flex items-center justify-between font-medium">Voucher bisa dipakai<Switch aria-label="Voucher bisa dipakai" checked={active} onCheckedChange={setActive} /></label>
          <label className="flex items-center justify-between gap-4 font-medium"><span>Tampilkan di self order<span className="block font-normal text-muted-foreground">Pelanggan melihat voucher ini dan memakainya sekali ketuk. Matikan untuk kode yang dibagikan khusus.</span></span><Switch aria-label="Tampilkan di self order" checked={shown} onCheckedChange={setShown} /></label>
          <Button type="submit" className="h-12 w-full text-base" disabled={busy}>Simpan</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
