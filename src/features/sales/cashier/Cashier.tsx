import { useEffect, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import type { Product } from '@/hooks/db-hooks';
import { lineTotal } from '@/domain/cart';
import { rp } from '@/lib/money';
import PaymentDialog from '@/features/sales/payment/PaymentDialog';
import SaleDone from '@/features/sales/components/SaleDone';
import ShiftBar from '@/features/sales/shift/ShiftBar';
import { toast } from 'sonner';
import CartPanel from './CartPanel';
import Catalog from './Catalog';
import LineDialog from './LineDialog';
import OpenBills from './OpenBills';
import TableBoard from './TableBoard';
import {
  CashierProvider,
  useCashier,
  type Line,
  type SaleResult,
} from './use-cashier';

/** Sama dengan `md:` di kelas keranjang. */
const wide = window.matchMedia('(min-width: 768px)');

function Till() {
  const c = useCashier();
  const [picked, setPicked] = useState<{
    product: Product;
    line?: Line;
  } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState<SaleResult | null>(null);

  // Keranjang geser hanya untuk ponsel. Saat tablet diputar, yang masih terbuka harus ikut tertutup.
  useEffect(() => {
    const close = () => {
      if (wide.matches) setSheet(false);
    };
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  const pick = (product: Product) => {
    if (product.variants?.length) setPicked({ product });
    else
      c.add({
        product,
        qty: 1,
        variants: [],
        notes: '',
        discountType: null,
        discountValue: 0,
      });
  };
  const pay = async () => {
    const issue = c.problem();
    if (issue) {
      toast.error(issue);
      return;
    }
    if (c.draft.channel) finish(await c.settleChannel());
    else setPaying(true);
  };
  const finish = (result: SaleResult | null) => {
    if (!result) return;
    setPaying(false);
    setSheet(false);
    setDone(result);
  };
  const hold = async () => {
    if (await c.hold()) setSheet(false);
  };
  const cart = (className: string, onClose?: () => void) => (
    <CartPanel
      className={className}
      onEdit={(line) => setPicked({ product: line.product, line })}
      onPay={() => void pay()}
      onHold={() => void hold()}
      onClose={onClose}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {!c.locked && (
          <SelectBox
            label="Outlet"
            placeholder="Pilih outlet"
            className="h-11 sm:w-64"
            value={c.outletId}
            onChange={c.chooseOutlet}
            options={optionsOf(c.outlets)}
          />
        )}
        {c.outletId && (
          <ShiftBar outletId={c.outletId} outletName={c.outlet?.name ?? ''} />
        )}
        {c.outletId && (
          <div className="ml-auto flex gap-2">
            <TableBoard onOpened={() => setSheet(!wide.matches)} />
            <OpenBills onOpened={() => setSheet(!wide.matches)} />
          </div>
        )}
      </div>
      {!c.canSell && (
        <p className="shrink-0 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          Akun ini hanya bisa melihat menu. Hak transaksi diatur admin di menu
          Akun.
        </p>
      )}
      <div className="flex min-h-0 flex-1 gap-3">
        <Catalog onPick={pick} scanning={!picked && !paying && !done} />
        {cart('hidden w-[21rem] shrink-0 md:flex lg:w-[24rem]')}
      </div>
      {c.count > 0 && (
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="fixed inset-x-3 bottom-[calc(var(--sab)+0.75rem)] z-30 flex h-14 items-center gap-3 rounded-2xl bg-primary px-5 text-primary-foreground shadow-lg md:hidden"
        >
          <ShoppingCart className="size-5" />
          <span className="flex-1 text-left font-medium">{c.count} item</span>
          <b className="tabular-nums">{rp(c.totals.total)}</b>
        </button>
      )}
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" hideClose className="h-[92dvh] md:hidden">
          <SheetTitle className="sr-only">Keranjang</SheetTitle>
          {cart('min-h-0 flex-1 rounded-none border-0', () => setSheet(false))}
        </SheetContent>
      </Sheet>
      {picked && (
        <LineDialog
          key={picked.line?.key ?? picked.product.id}
          product={picked.product}
          line={picked.line}
          onClose={() => setPicked(null)}
        />
      )}
      {paying && (
        <PaymentDialog
          due={c.totals.total}
          subtotal={c.totals.subtotal}
          initialPayments={c.draft.payments}
          methods={c.paymentMethods}
          outlet={c.outlet}
          customerName={c.draft.customer}
          busy={c.busy}
          lines={c.draft.lines.map((l) => ({
            key: l.key,
            name: l.product.name,
            qty: l.qty,
            total: lineTotal(l, c.prices),
          }))}
          onPayments={(payments) => c.patch({ payments })}
          onClose={() => setPaying(false)}
          onSettle={async (payments) => finish(await c.settle(payments))}
          onHold={async (payments) => {
            if (await c.hold(payments)) {
              setPaying(false);
              setSheet(false);
            }
          }}
        />
      )}
      {done && <SaleDone {...done} onClose={() => setDone(null)} />}
    </div>
  );
}

export default function Cashier() {
  return (
    <CashierProvider>
      <Till />
    </CashierProvider>
  );
}
