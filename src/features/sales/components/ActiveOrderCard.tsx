import {
  Check,
  ChefHat,
  Clock,
  Pencil,
  Printer,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, StatusPill } from '@/components/ui/surface';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { channelName } from '@/domain/channels';
import { phoneKey } from '@/domain/customers';
import { SELF_ORDER, stageLabel } from '@/domain/kitchen';
import { parseTable, tableLabel, TAKEAWAY } from '@/domain/tables';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { openExternal } from '@/lib/native';

/** Pesanan yang menunggu lebih lama dari ini ditandai merah. */
const LATE_MINUTES = 20;

function placeOf(order: Transaction): string {
  const channel = channelName(order.channel);
  if (channel) return [channel, order.channelRef].filter(Boolean).join(' ');
  if (!order.tableNumber || order.tableNumber === TAKEAWAY) return TAKEAWAY;
  return order.tableNumber.includes(' - ')
    ? `${tableLabel(order.tableNumber)}, ${parseTable(order.tableNumber).area}`
    : tableLabel(order.tableNumber);
}

/** Membuka WhatsApp dengan pesan yang sudah terisi. Kasir yang menekan kirim. */
function tell(order: Transaction) {
  const news =
    order.kitchenStatus === 'siap' ? 'sudah siap' : 'sedang kami siapkan';
  const text = `Halo ${order.customerName ?? 'Kak'}, pesanan nomor ${order.queueNumber ?? order.receiptNumber} di ${order.outletName ?? 'outlet kami'} ${news}. Terima kasih.`;
  void openExternal(
    `https://wa.me/${phoneKey(order.whatsapp)}?text=${encodeURIComponent(text)}`,
  );
}

interface Props {
  order: Transaction;
  items: TransactionItemRecord[];
  showOutlet: boolean;
  hasKitchen: boolean;
  busy: boolean;
  onPrint: () => void;
  /** Kosong bila akun hanya boleh melihat. */
  onPay?: () => void;
  onEdit?: () => void;
  onCancel: () => void;
  onMove: (stage: string) => void;
}

/** Satu pesanan yang belum dibayar atau belum diserahkan. */
export default function ActiveOrderCard({
  order,
  items,
  showOutlet,
  hasKitchen,
  busy,
  onPrint,
  onPay,
  onEdit,
  onCancel,
  onMove,
}: Props) {
  const number = order.queueNumber ?? order.receiptNumber;
  const settled = order.status === 'lunas';
  const paid = settled ? order.total : Number(order.paymentAmount) || 0;
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(order.date).getTime()) / 60_000),
  );
  const cooking = hasKitchen && order.kitchenStatus !== 'siap';
  const stage = stageLabel(order.kitchenStatus);
  return (
    <li>
      <Card className="flex h-full flex-col">
        <div className="flex items-start gap-2 p-4 pb-3 pr-2">
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2">
              <b className="text-2xl leading-none tabular-nums">{number}</b>
              <span className="truncate font-medium">{order.customerName}</span>
            </p>
            <p className="mt-1.5 truncate text-sm text-muted-foreground">
              {placeOf(order)}
              {showOutlet && `. ${order.outletName}`}
            </p>
          </div>
          {order.whatsapp && (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={`Kabari ${order.customerName ?? order.receiptNumber} lewat WhatsApp`}
              onClick={() => tell(order)}
            >
              <WhatsAppIcon brand className="!size-5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Cetak ${number}`}
            onClick={onPrint}
          >
            <Printer className="!size-5" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-3">
          <StatusPill tone={minutes >= LATE_MINUTES ? 'merah' : 'netral'}>
            <Clock className="size-3.5" />
            {minutes < 60
              ? `${minutes} menit`
              : `${Math.floor(minutes / 60)} jam`}
          </StatusPill>
          <StatusPill tone={settled ? 'hijau' : 'kuning'}>
            {settled
              ? 'Lunas'
              : paid > 0
                ? 'Dibayar sebagian'
                : 'Belum dibayar'}
          </StatusPill>
          {stage && (
            <StatusPill
              tone={order.kitchenStatus === 'siap' ? 'hijau' : 'ungu'}
            >
              {stage}
            </StatusPill>
          )}
          {order.source === SELF_ORDER && (
            <StatusPill tone="biru">
              {order.paymentMethodName
                ? `Self order, ${order.paymentMethodName}`
                : 'Self order'}
            </StatusPill>
          )}
        </div>

        <ul className="flex-1 space-y-1.5 border-y px-4 py-3 text-sm">
          {items.map((item, index) => (
            <li key={index} className="flex gap-2">
              <b className="w-6 shrink-0 tabular-nums">{item.quantity}</b>
              <span className="min-w-0">
                {item.productName}
                {!!item.selectedVariants?.length && (
                  <span className="text-muted-foreground">
                    {' '}
                    {item.selectedVariants
                      .map((variant) => variant.optionName)
                      .join(', ')}
                  </span>
                )}
                {item.notes && (
                  <span className="block text-amber-700 dark:text-amber-400">
                    {item.notes}
                  </span>
                )}
              </span>
            </li>
          ))}
          {order.remarks && (
            <li className="flex gap-2 pt-1 text-amber-700 dark:text-amber-400">
              <StickyNote className="mt-0.5 size-4 shrink-0" />
              {order.remarks}
            </li>
          )}
        </ul>

        <div className="space-y-3 p-4">
          <p className="flex items-baseline justify-between text-sm text-muted-foreground">
            {!settled && paid > 0 ? `Sisa dari ${rp(order.total)}` : 'Total'}
            <b className="text-lg tabular-nums text-foreground">
              {rp(settled ? order.total : order.total - paid)}
            </b>
          </p>
          {onPay && settled && (
            <Button
              className="h-12 w-full"
              variant={cooking ? 'outline' : 'default'}
              disabled={cooking || busy}
              onClick={() => onMove('diantarkan')}
            >
              {cooking ? (
                <>
                  <ChefHat />
                  Menunggu dapur
                </>
              ) : (
                <>
                  <Check />
                  Sudah diserahkan
                </>
              )}
            </Button>
          )}
          {onPay && !settled && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                className="size-12 text-destructive hover:text-destructive"
                aria-label={`Batalkan ${number}`}
                disabled={busy}
                onClick={onCancel}
              >
                <Trash2 className="!size-5" />
              </Button>
              {onEdit && !paid && (
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12"
                  aria-label={`Ubah ${number}`}
                  onClick={onEdit}
                >
                  <Pencil className="!size-5" />
                </Button>
              )}
              {order.kitchenStatus === 'pending' && (
                <Button
                  variant="outline"
                  className="h-12 px-3.5"
                  disabled={busy}
                  onClick={() => onMove('diproses')}
                >
                  Terima
                </Button>
              )}
              <Button
                className="h-12 flex-1 text-base"
                disabled={busy}
                onClick={onPay}
              >
                Bayar
              </Button>
            </div>
          )}
        </div>
      </Card>
    </li>
  );
}
