import { paymentNames } from '@/data/payment-methods';
import { phoneKey } from '@/domain/customers';
import { readReceiptConfig } from '@/domain/receipt';
import {
  useDbQuery,
  type Outlet,
  type PaymentMethod,
  type StoreSettings,
  type Transaction,
  type TransactionItemRecord,
} from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { rp } from '@/lib/money';
import { receiptPrinter } from '@/lib/printer';
import { ReceiptPaper } from './ReceiptPaper';

/** Struk satu pesanan beserta cara mengeluarkannya. `paper` harus ditampilkan, atau ditaruh di luar layar. */
export function useReceipt(order: Transaction, items: TransactionItemRecord[]) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const outlet = useDbQuery<Outlet>('outlets').find(
    (o) => String(o.id) === String(order.outletId),
  );
  const methodName = paymentNames(
    order,
    useDbQuery<PaymentMethod>('paymentMethods'),
  );
  const slip = useSlip(
    `Struk-${order.receiptNumber}`,
    receiptPrinter,
    `Struk ${store?.storeName ?? ''} ${order.receiptNumber}, total ${rp(order.total)}. Terima kasih.`,
    phoneKey(order.whatsapp),
  );
  const paper = (
    <ReceiptPaper
      ref={slip.ref}
      config={readReceiptConfig(store)}
      store={store}
      outlet={outlet}
      order={order}
      items={items}
      methodName={methodName}
    />
  );
  return { slip, paper, store, outlet, methodName };
}
