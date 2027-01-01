import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { useOrderItems } from '@/data/use-orders';
import { favouriteItems, type Customer } from '@/domain/customers';
import { jakartaDate } from '@/domain/dates';
import type { Transaction } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { openExternal } from '@/lib/native';

const day = (date: string | Date): string =>
  new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Ringkasan satu pelanggan, menu kesukaannya, dan semua transaksinya. */
export default function CustomerDetail({
  customer,
  onClose,
}: {
  customer: Customer<Transaction>;
  onClose: () => void;
}) {
  const { canView } = usePermissions();
  const items = useOrderItems(customer.orders);
  const favourites = useMemo(() => favouriteItems(items), [items]);
  const facts = [
    ['Total belanja', rp(customer.spent)],
    ['Transaksi', String(customer.orders.length)],
    ['Rata-rata', rp(customer.spent / customer.orders.length)],
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>{customer.name}</DialogTitle>
          <DialogDescription>
            {customer.phone
              ? `+${customer.phone}`
              : 'Nomor WhatsApp belum tercatat.'}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1">
          <dl className="grid grid-cols-3 divide-x rounded-xl bg-muted/70 py-3">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0 px-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 break-words font-bold tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {favourites.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Menu kesukaan</h3>
              <ul className="flex flex-wrap gap-2">
                {favourites.map((item) => (
                  <li
                    key={item.name}
                    className="rounded-full border px-3 py-1.5 text-sm"
                  >
                    {item.name}{' '}
                    <b className="tabular-nums text-primary">{item.count}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3 className="mb-1 text-sm font-semibold">Transaksi</h3>
            <ul className="divide-y text-sm">
              {customer.orders.map((order) => {
                const body = (
                  <>
                    <span className="min-w-0 flex-1">
                      <b className="block font-medium">{day(order.date)}</b>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {[order.receiptNumber, order.outletName]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    <b className="shrink-0 tabular-nums">{rp(order.total)}</b>
                  </>
                );
                return (
                  <li key={String(order.id)}>
                    {canView('history') ? (
                      <Link
                        to={`/admin/history?cari=${encodeURIComponent(order.receiptNumber)}&dari=${jakartaDate(order.date)}`}
                        className="flex items-center gap-3 rounded-lg py-3 hover:bg-accent"
                      >
                        {body}
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </Link>
                    ) : (
                      <span className="flex items-center gap-3 py-3">
                        {body}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        {customer.phone && (
          <Button
            className="h-12"
            onClick={() => void openExternal(`https://wa.me/${customer.phone}`)}
          >
            <WhatsAppIcon />
            Kirim pesan WhatsApp
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
