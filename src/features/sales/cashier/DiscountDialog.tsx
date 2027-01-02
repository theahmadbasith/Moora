import { useState } from 'react';
import { Tag } from 'lucide-react';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  orderDiscount,
  voucherProblem,
  type DiscountType,
} from '@/domain/cart';
import { useDbQuery, type Voucher } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { ownColor } from '@/features/sales/vouchers/voucher-text';
import { useCashier } from './use-cashier';

export default function DiscountDialog({ onClose }: { onClose: () => void }) {
  const { draft, patch, totals, applyVoucher, prices } = useCashier();
  const vouchers = useDbQuery<Voucher>('vouchers');
  const manual = draft.voucherCode ? null : draft.discount;
  const [type, setType] = useState<DiscountType>(manual?.type ?? 'nominal');
  const [value, setValue] = useState(manual?.value ?? 0);
  const [code, setCode] = useState('');
  const usable = vouchers.filter(
    (v) => !voucherProblem(v, draft.lines, Date.now(), prices),
  );
  const use = (voucher: string) => {
    if (applyVoucher(voucher)) onClose();
  };
  const cut = orderDiscount(draft.lines, { type, value }, prices);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Potongan</DialogTitle>
          <DialogDescription>Subtotal {rp(totals.subtotal)}</DialogDescription>
        </DialogHeader>
        {draft.voucherCode ? (
          <div className="flex items-center gap-3 rounded-xl border border-primary bg-primary/10 p-3.5">
            <Tag className="size-5 shrink-0 text-primary" />
            <p className="flex-1 text-sm">
              <b className="block font-mono">{draft.voucherCode}</b>Memotong{' '}
              {rp(totals.discount)}
            </p>
            <Button
              variant="outline"
              className="h-11"
              onClick={() => {
                patch({ voucherCode: null, discount: null });
              }}
            >
              Lepas
            </Button>
          </div>
        ) : (
          <>
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) use(code);
              }}
            >
              <Label htmlFor="kode-voucher" className="font-semibold">
                Voucher
              </Label>
              <div className="flex gap-2">
                <Input
                  id="kode-voucher"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={code}
                  placeholder="Kode voucher"
                  className="h-12 font-mono text-base uppercase"
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="h-12"
                  disabled={!code.trim()}
                >
                  Pakai
                </Button>
              </div>
              {usable.length > 0 && (
                <ul
                  aria-label="Voucher yang bisa dipakai"
                  className="max-h-56 space-y-2 overflow-y-auto pt-1"
                >
                  {usable.map((voucher) => (
                    <li key={voucher.id}>
                      <button
                        type="button"
                        onClick={() => use(voucher.code)}
                        className="flex min-h-14 w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-accent"
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-9 shrink-0 place-items-center rounded-lg text-white"
                          style={{
                            background:
                              ownColor(voucher) || 'hsl(var(--primary))',
                          }}
                        >
                          <Tag className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block font-mono text-sm">
                            {voucher.code}
                          </b>
                          {voucher.title && (
                            <span className="block truncate text-[13px] text-muted-foreground">
                              {voucher.title}
                            </span>
                          )}
                        </span>
                        <b className="shrink-0 tabular-nums text-primary">
                          {voucher.type === 'percentage'
                            ? `${voucher.value}%`
                            : rp(voucher.value)}
                        </b>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </form>
            <div className="space-y-2">
              <Label htmlFor="potongan" className="font-semibold">
                Potongan manual
              </Label>
              <AmountField
                id="potongan"
                label="Potongan manual"
                type={type}
                value={value}
                onChange={(unit, amount) => {
                  setType(unit);
                  setValue(amount);
                }}
              />
              {value > 0 && (
                <p className="text-sm text-muted-foreground">
                  Memotong {rp(cut)}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {draft.discount && (
                <Button
                  variant="outline"
                  className="h-12 text-destructive"
                  onClick={() => {
                    patch({ discount: null });
                    onClose();
                  }}
                >
                  Hapus
                </Button>
              )}
              <Button
                className="h-12 flex-1"
                disabled={!value}
                onClick={() => {
                  patch({ discount: { type, value }, voucherCode: null });
                  onClose();
                }}
              >
                Pakai potongan
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
