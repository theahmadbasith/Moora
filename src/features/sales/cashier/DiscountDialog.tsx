import { useState } from 'react';
import { Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { orderDiscount, voucherProblem, type DiscountType } from '@/domain/cart';
import { useDbQuery, type Voucher } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useCashier } from './use-cashier';

export default function DiscountDialog({ onClose }: { onClose: () => void }) {
  const { draft, patch, totals, applyVoucher, markup } = useCashier();
  const vouchers = useDbQuery<Voucher>('vouchers');
  const manual = draft.voucherCode ? null : draft.discount;
  const [type, setType] = useState<DiscountType>(manual?.type ?? 'nominal');
  const [value, setValue] = useState(manual?.value ?? 0);
  const [code, setCode] = useState('');
  const usable = vouchers.filter(v => !voucherProblem(v, draft.lines));
  const use = (voucher: string) => { if (applyVoucher(voucher)) onClose(); };
  const cut = orderDiscount(draft.lines, { type, value }, markup);

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left"><DialogTitle>Potongan</DialogTitle><DialogDescription>Subtotal {rp(totals.subtotal)}</DialogDescription></DialogHeader>
        {draft.voucherCode ? (
          <div className="flex items-center gap-3 rounded-xl border border-primary bg-primary/10 p-3.5">
            <Tag className="size-5 shrink-0 text-primary" />
            <p className="flex-1 text-sm"><b className="block font-mono">{draft.voucherCode}</b>Memotong {rp(totals.discount)}</p>
            <Button variant="outline" className="h-11" onClick={() => { patch({ voucherCode: null, discount: null }); }}>Lepas</Button>
          </div>
        ) : (
          <>
            <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (code.trim()) use(code); }}>
              <Label htmlFor="kode-voucher" className="font-semibold">Voucher</Label>
              <div className="flex gap-2"><Input id="kode-voucher" autoCapitalize="characters" autoComplete="off" value={code} placeholder="Kode voucher" className="h-12 font-mono text-base uppercase" onChange={e => setCode(e.target.value.toUpperCase())} /><Button type="submit" variant="outline" className="h-12" disabled={!code.trim()}>Pakai</Button></div>
              {usable.length > 0 && <div className="flex flex-wrap gap-2 pt-1">{usable.slice(0, 8).map(v => <button key={v.id} type="button" onClick={() => use(v.code)} className="h-10 rounded-full border px-3.5 text-sm hover:bg-accent"><b className="font-mono">{v.code}</b> {v.type === 'percentage' ? `${v.value}%` : rp(v.value)}</button>)}</div>}
            </form>
            <div className="space-y-2">
              <Label htmlFor="potongan" className="font-semibold">Potongan manual</Label>
              <div className="flex gap-2">
                <div className="flex shrink-0 rounded-lg border p-1">{(['nominal', 'percentage'] as const).map(k => <button key={k} type="button" aria-pressed={type === k} onClick={() => { setType(k); setValue(0); }} className={cn('h-10 w-12 rounded-md text-sm font-semibold', type === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{k === 'nominal' ? 'Rp' : '%'}</button>)}</div>
                <Input id="potongan" inputMode="numeric" className="h-12 text-base" placeholder="0" value={value ? value.toLocaleString('id-ID') : ''} onChange={e => setValue(type === 'percentage' ? Math.min(100, digits(e.target.value)) : digits(e.target.value))} />
              </div>
              {value > 0 && <p className="text-sm text-muted-foreground">Memotong {rp(cut)}</p>}
            </div>
            <div className="flex gap-2">
              {draft.discount && <Button variant="outline" className="h-12 text-destructive" onClick={() => { patch({ discount: null }); onClose(); }}>Hapus</Button>}
              <Button className="h-12 flex-1" disabled={!value} onClick={() => { patch({ discount: { type, value }, voucherCode: null }); onClose(); }}>Pakai potongan</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
