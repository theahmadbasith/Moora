import { useState } from 'react';
import {
  ClipboardCheck,
  Clock,
  Printer,
  RotateCcw,
  SearchX,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, StatCard, StatGrid } from '@/components/ui/surface';
import { channelName } from '@/domain/channels';
import type { Transaction, TransactionItemRecord } from '@/hooks/db-hooks';
import { formatReceiptTable } from '@/lib/utils';

interface Row extends Transaction {
  kitchenAt?: string;
}
interface Props {
  orders: Row[];
  items: TransactionItemRecord[];
  onPrint: (order: Transaction) => void;
  onUndo: (order: Transaction) => void;
}

const clock = (value?: string | Date) =>
  value
    ? new Date(value).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';
const hourOf = (order: Row) => clock(order.date).slice(0, 2);
const placeOf = (order: Row) =>
  channelName(order.channel) ?? formatReceiptTable(order.tableNumber);
const waitOf = (order: Row) =>
  order.kitchenAt
    ? (new Date(order.kitchenAt).getTime() - new Date(order.date).getTime()) /
      60_000
    : -1;

/** Pesanan yang selesai hari ini. Yang terlanjur ditandai bisa dikembalikan. */
export default function DoneList({ orders, items, onPrint, onUndo }: Props) {
  const [text, setText] = useState('');
  const [hour, setHour] = useState('');
  const [place, setPlace] = useState('');
  const word = text.trim().toLowerCase();
  const itemsOf = (order: Row) =>
    items.filter((item) => String(item.transactionId) === String(order.id));
  const choices = (of: (order: Row) => string) =>
    [...new Set(orders.map(of))].sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true }),
    );
  const list = orders
    .filter(
      (order) =>
        (!hour || hourOf(order) === hour) &&
        (!place || placeOf(order) === place),
    )
    .filter(
      (order) =>
        !word ||
        [
          order.queueNumber,
          order.customerName,
          order.receiptNumber,
          placeOf(order),
          ...itemsOf(order).map((item) => item.productName),
        ].some((value) => value?.toLowerCase().includes(word)),
    );
  const waits = orders.map(waitOf).filter((minutes) => minutes >= 0);
  const ids = new Set(orders.map((order) => String(order.id)));
  const portions = items.reduce(
    (sum, item) =>
      sum + (ids.has(String(item.transactionId)) ? item.quantity : 0),
    0,
  );

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      <StatGrid>
        <StatCard
          icon={ClipboardCheck}
          tone="hijau"
          label="Pesanan selesai"
          value={orders.length}
        />
        <StatCard
          icon={UtensilsCrossed}
          tone="tema"
          label="Porsi"
          value={portions}
        />
        <StatCard
          icon={Clock}
          tone="kuning"
          label="Rata-rata selesai"
          value={
            waits.length
              ? `${Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)} menit`
              : '-'
          }
        />
      </StatGrid>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <SearchField
          label="Cari pesanan selesai"
          placeholder="Cari nomor, nama, atau menu"
          className="col-span-2 sm:flex-1"
          value={text}
          onChange={setText}
        />
        <SelectBox
          label="Jam masuk"
          className="min-w-0 sm:w-44"
          value={hour}
          onChange={setHour}
          options={[
            { value: '', label: 'Semua jam' },
            ...choices(hourOf).map((value) => ({
              value,
              label: `Jam ${value}.00`,
            })),
          ]}
        />
        <SelectBox
          label="Meja atau tempat"
          className="min-w-0 sm:w-44"
          value={place}
          onChange={setPlace}
          options={[
            { value: '', label: 'Semua meja' },
            ...choices(placeOf).map((value) => ({ value, label: value })),
          ]}
        />
      </div>
      {!list.length ? (
        orders.length ? (
          <EmptyState
            icon={SearchX}
            title="Pesanan tidak ditemukan"
            note="Ubah pencarian atau saringannya."
          />
        ) : (
          <EmptyState
            icon={ClipboardCheck}
            title="Belum ada yang selesai hari ini"
            note="Pesanan yang sudah diserahkan muncul di sini."
          />
        )
      ) : (
        <Card>
          <ul className="divide-y">
            {list.map((order) => (
              <li
                key={order.id}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 p-3.5 sm:grid-cols-[4rem_minmax(0,1fr)_auto_auto] sm:px-4"
              >
                <b className="text-xl tabular-nums">
                  {order.queueNumber ?? order.receiptNumber.slice(-4)}
                </b>
                <div className="min-w-0 text-sm">
                  <p className="truncate font-semibold">
                    {[placeOf(order), order.customerName]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <p className="line-clamp-2 text-muted-foreground">
                    {itemsOf(order)
                      .map((item) => `${item.quantity} ${item.productName}`)
                      .join(', ')}
                  </p>
                </div>
                <p className="text-right text-sm tabular-nums text-muted-foreground">
                  {clock(order.kitchenAt)}
                  {waitOf(order) >= 0 && (
                    <span className="block text-xs">
                      {Math.round(waitOf(order))} menit
                    </span>
                  )}
                </p>
                <div className="flex gap-2 max-sm:col-span-3">
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11"
                    aria-label={`Cetak tiket ${order.queueNumber ?? order.receiptNumber}`}
                    onClick={() => onPrint(order)}
                  >
                    <Printer />
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11 max-sm:flex-1"
                    onClick={() => onUndo(order)}
                  >
                    <RotateCcw />
                    Kembalikan
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
