import { useMemo, useState } from 'react';
import { ClipboardCopy, PackageCheck, ShoppingBasket } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Stepper } from '@/components/ui/stepper';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { useAllOutletProducts } from '@/data/outlet-menu';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { phoneKey } from '@/domain/customers';
import { jakartaDate } from '@/domain/dates';
import { salesIn } from '@/domain/insight';
import { addDays, startOf } from '@/domain/report';
import {
  activeDays,
  COVER_CHOICES,
  daysLeftText,
  restockList,
  shoppingText,
  type Urgency,
} from '@/domain/restock';
import { useDbQuery, type Supplier } from '@/hooks/db-hooks';
import { useReadsSales } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { openExternal } from '@/lib/native';
import { cn } from '@/lib/utils';
import { OutletSelect, useStockOutlet } from './use-stock-outlet';

/** Dua minggu cukup panjang untuk menangkap akhir pekan, cukup pendek untuk mengikuti musim. */
const LOOK_BACK = 14;
const TONE: Record<Urgency, Tone> = {
  habis: 'merah',
  segera: 'kuning',
  aman: 'hijau',
};
type Show = 'perlu' | 'semua';

interface StockIn {
  productId: string;
  supplierId?: string;
  outletId?: string | null;
  date: string;
}

/** Perkiraan barang yang akan habis dan jumlah yang perlu dibeli, siap dikirim ke supplier. */
export default function Restock() {
  const { outlet, outlets, locked, choose, products } = useStockOutlet();
  const outletId = outlet ? String(outlet.id) : '';
  const readsSales = useReadsSales();
  const [cover, setCover] = useState('7');
  const [show, setShow] = useState<Show>('perlu');
  const [text, setText] = useState('');
  const [supplierId, setSupplierId] = useState('');
  /** Jumlah yang diubah sendiri. Selain itu mengikuti perkiraan. */
  const [edited, setEdited] = useState<Record<string, number>>({});

  const range = useMemo(() => {
    const today = jakartaDate();
    return { from: addDays(today, 1 - LOOK_BACK), to: today };
  }, []);
  const since = useMemo(() => startOf(range.from), [range]);
  const { orders, loading } = useOrders({ since, outletId: outletId || null });
  const sold = useMemo(
    () => salesIn(orders, range).filter((order) => order.status !== 'batal'),
    [orders, range],
  );
  const items = useOrderItems(sold);
  const settings = useAllOutletProducts();
  const suppliers = useDbQuery<Supplier>('suppliers');
  const arrivals = useDbQuery<StockIn>('stockIns');

  /** Supplier terakhir tiap barang, diambil dari catatan stok masuk. */
  const supplierOf = useMemo(() => {
    const latest = new Map<string, StockIn>();
    for (const row of arrivals) {
      if (!row.supplierId) continue;
      const known = latest.get(String(row.productId));
      if (!known || row.date > known.date)
        latest.set(String(row.productId), row);
    }
    return (productId: string): string =>
      String(latest.get(productId)?.supplierId ?? '');
  }, [arrivals]);

  const rows = useMemo(() => {
    const minimum = new Map(
      settings
        .filter((row) => String(row.outletId) === outletId)
        .map((row) => [String(row.productId), row.minStock ?? 0]),
    );
    return restockList(
      products,
      items,
      activeDays(
        sold.map((order) => order.date),
        range,
        LOOK_BACK,
      ),
      Number(cover),
      (productId) => minimum.get(productId) ?? 0,
    );
  }, [products, items, sold, settings, outletId, range, cover]);

  const quantityOf = (row: (typeof rows)[number]): number =>
    edited[row.id] ?? row.need;
  const word = text.trim().toLowerCase();
  const list = rows.filter(
    (row) =>
      (show === 'semua' || quantityOf(row) > 0 || row.urgency !== 'aman') &&
      (!supplierId || supplierOf(row.id) === supplierId) &&
      (!word || row.name.toLowerCase().includes(word)),
  );
  const basket = list.filter((row) => quantityOf(row) > 0);
  const cost = basket.reduce((total, row) => {
    const product = products.find((entry) => String(entry.id) === row.id);
    return total + (Number(product?.hpp) || 0) * quantityOf(row);
  }, 0);

  const message = (): string =>
    shoppingText(
      outlet?.name ?? '',
      basket.map((row) => ({
        name: row.name,
        unit: row.unit,
        quantity: quantityOf(row),
      })),
      new Date().toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    );
  const send = async () => {
    const supplier = suppliers.find((row) => String(row.id) === supplierId);
    // Tanpa nomor, WhatsApp membuka daftar kontaknya sendiri.
    const phone = phoneKey(supplier?.phone);
    await openExternal(
      `https://wa.me/${phone}?text=${encodeURIComponent(message())}`,
    );
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message());
      toast.success('Daftar belanja disalin.');
    } catch {
      toast.error('Daftar belanja belum bisa disalin di perangkat ini.');
    }
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
        <SearchField
          className="col-span-2 lg:flex-1"
          label="Cari barang"
          placeholder="Cari barang"
          value={text}
          onChange={setText}
        />
        {outlets.length > 1 && !locked && (
          <div className="max-lg:col-span-2 lg:w-52">
            <OutletSelect
              outlets={outlets}
              outlet={outlet}
              locked={locked}
              onChoose={(id) => {
                choose(id);
                setEdited({});
              }}
            />
          </div>
        )}
        {suppliers.length > 0 && (
          <SelectBox
            label="Saring supplier"
            className="lg:w-48"
            value={supplierId}
            onChange={setSupplierId}
            options={optionsOf(suppliers, 'Semua supplier')}
          />
        )}
        <SelectBox
          label="Cukup untuk"
          className={cn('lg:w-44', !suppliers.length && 'max-lg:col-span-2')}
          value={cover}
          onChange={(value) => {
            setCover(value);
            setEdited({});
          }}
          options={COVER_CHOICES.map((days) => ({
            value: String(days),
            label: `Cukup ${days} hari`,
          }))}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-3">
          <Segmented
            label="Barang yang ditampilkan"
            value={show}
            onChange={setShow}
            options={[
              { value: 'perlu', label: 'Perlu dibeli' },
              { value: 'semua', label: 'Semua barang' },
            ]}
          />
          {loading ? (
            <div
              role="status"
              aria-label="Menghitung kebutuhan stok"
              className="h-60 animate-pulse rounded-2xl bg-muted"
            />
          ) : !list.length ? (
            <EmptyState
              icon={PackageCheck}
              title={
                rows.length
                  ? 'Tidak ada yang perlu dibeli'
                  : 'Belum ada barang yang stoknya dihitung'
              }
              note={
                rows.length
                  ? `Stok cukup untuk ${cover} hari ke depan.`
                  : 'Nyalakan hitung stok di Daftar Produk.'
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y">
                {list.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2.5 p-3.5 sm:flex-nowrap sm:px-5"
                  >
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-semibold">{row.name}</p>
                      <p className="text-sm text-muted-foreground">
                        Sisa {row.stock.toLocaleString('id-ID')} {row.unit}
                        {row.daily > 0 &&
                          `, terjual ${row.daily.toLocaleString('id-ID')} per hari`}
                      </p>
                    </div>
                    <StatusPill tone={TONE[row.urgency]}>
                      {daysLeftText(row)}
                    </StatusPill>
                    <Stepper
                      name={row.name}
                      min={0}
                      value={quantityOf(row)}
                      onChange={(quantity) =>
                        setEdited((was) => ({ ...was, [row.id]: quantity }))
                      }
                      className="max-sm:ml-auto"
                    />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card className="p-5 lg:sticky lg:top-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
            >
              <ShoppingBasket className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold leading-tight">Daftar belanja</h2>
              <p className="text-sm text-muted-foreground">
                {basket.length.toLocaleString('id-ID')} barang
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Perkiraan belanja
          </p>
          <p className="text-2xl font-bold tabular-nums">{rp(cost)}</p>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
            {readsSales
              ? `Dari harga modal terakhir dan penjualan ${LOOK_BACK} hari ini.`
              : 'Akun ini tidak bisa melihat penjualan, jadi yang dihitung hanya stok minimum.'}
          </p>
          <div className="mt-5 grid gap-2">
            <Button
              className="h-12"
              disabled={!basket.length}
              onClick={() => void send()}
            >
              <WhatsAppIcon />
              Kirim lewat WhatsApp
            </Button>
            <Button
              variant="outline"
              className="h-12"
              disabled={!basket.length}
              onClick={() => void copy()}
            >
              <ClipboardCopy />
              Salin daftar
            </Button>
          </div>
        </Card>
      </div>
    </section>
  );
}
