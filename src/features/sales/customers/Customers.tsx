import { useMemo, useState } from 'react';
import { ChevronRight, Repeat, Users, Wallet, WalletCards } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { SelectBox } from '@/components/ui/select-box';
import {
  Card,
  EmptyState,
  StatCard,
  StatGrid,
  StatusPill,
} from '@/components/ui/surface';
import { useOrders } from '@/data/use-orders';
import {
  customersOf,
  inGroup,
  LOYAL_VISITS,
  sortCustomers,
  type Customer,
  type CustomerGroup,
  type CustomerSort,
} from '@/domain/customers';
import { jakartaDate } from '@/domain/dates';
import { addDays, startOf } from '@/domain/report';
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { initials } from '@/lib/initials';
import CustomerDetail from './CustomerDetail';

/** Dibatasi supaya halaman tetap ringan saat transaksi sudah banyak. */
const DAYS = 90;
const STEP = 50;
const GROUPS: { value: CustomerGroup; label: string }[] = [
  { value: 'semua', label: 'Semua' },
  { value: 'langganan', label: 'Langganan' },
  { value: 'baru', label: 'Baru sekali' },
  { value: 'lama', label: 'Lama tidak datang' },
];
const SORTS: { value: CustomerSort; label: string }[] = [
  { value: 'belanja', label: 'Belanja terbesar' },
  { value: 'sering', label: 'Paling sering datang' },
  { value: 'terakhir', label: 'Terakhir datang' },
  { value: 'nama', label: 'Nama A sampai Z' },
];
const day = (date: string | Date): string =>
  new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export default function Customers() {
  const since = useMemo(() => startOf(addDays(jakartaDate(), -DAYS)), []);
  const { orders, loading } = useOrders({ since });
  const [text, setText] = useState('');
  const [group, setGroup] = useState<CustomerGroup>('semua');
  const [sort, setSort] = useState<CustomerSort>('belanja');
  const [limit, setLimit] = useState(STEP);
  const [open, setOpen] = useState<Customer<Transaction> | null>(null);
  const all = useMemo(() => customersOf<Transaction>(orders), [orders]);

  const words = text.trim().toLowerCase();
  const number = words.replace(/\D/g, '').replace(/^0/, '');
  const matches = (customer: Customer<Transaction>) =>
    !words ||
    customer.name.toLowerCase().includes(words) ||
    (!!number && customer.phone.includes(number));
  const list = sortCustomers(
    all.filter((customer) => inGroup(customer, group) && matches(customer)),
    sort,
  );
  const spent = all.reduce((sum, customer) => sum + customer.spent, 0);
  const narrow = (change: () => void) => {
    change();
    setLimit(STEP);
  };

  return (
    <div className="space-y-4 pb-10" aria-busy={loading}>
      <StatGrid className="md:!grid-cols-4">
        <StatCard
          label="Pelanggan"
          icon={Users}
          tone="biru"
          value={all.length}
          note={`${DAYS} hari terakhir`}
        />
        <StatCard
          label="Datang lagi"
          icon={Repeat}
          tone="hijau"
          value={all.filter((customer) => customer.orders.length > 1).length}
          note={
            all.length
              ? `${Math.round((all.filter((customer) => customer.orders.length > 1).length / all.length) * 100)}% dari semua`
              : undefined
          }
        />
        <StatCard
          label="Total belanja"
          icon={Wallet}
          tone="ungu"
          value={rp(spent)}
        />
        <StatCard
          label="Rata-rata per orang"
          icon={WalletCards}
          tone="kuning"
          value={rp(all.length ? spent / all.length : 0)}
        />
      </StatGrid>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_15rem]">
        <SearchField
          label="Cari pelanggan"
          placeholder="Cari nama atau nomor WhatsApp"
          value={text}
          onChange={(value) => narrow(() => setText(value))}
        />
        <SelectBox
          label="Urutkan"
          value={sort}
          onChange={(value) => narrow(() => setSort(value as CustomerSort))}
          options={SORTS}
        />
      </div>
      <Segmented
        as="tab"
        label="Kelompok pelanggan"
        value={group}
        onChange={(value) => narrow(() => setGroup(value))}
        options={GROUPS.map((option) => ({
          ...option,
          count: all.filter((customer) => inGroup(customer, option.value))
            .length,
        }))}
      />

      {loading && !all.length ? (
        <div
          aria-label="Memuat pelanggan"
          className="h-72 animate-pulse rounded-2xl bg-muted"
        />
      ) : !list.length ? (
        <EmptyState
          icon={Users}
          title={
            all.length ? 'Pelanggan tidak ditemukan' : 'Belum ada pelanggan'
          }
          note={
            all.length
              ? 'Ubah pencarian atau kelompoknya.'
              : 'Isi nama atau nomor WhatsApp saat mencatat pesanan supaya muncul di sini.'
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {list.slice(0, limit).map((customer) => (
              <li key={customer.key}>
                <button
                  type="button"
                  aria-label={`Lihat ${customer.name}`}
                  onClick={() => setOpen(customer)}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-accent"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary"
                  >
                    {initials(customer.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <b className="truncate font-semibold">{customer.name}</b>
                      {customer.orders.length >= LOYAL_VISITS && (
                        <StatusPill tone="hijau" className="max-sm:hidden">
                          Langganan
                        </StatusPill>
                      )}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {[
                        customer.phone && `+${customer.phone}`,
                        `Terakhir ${day(customer.last)}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <b className="block tabular-nums">{rp(customer.spent)}</b>
                    <span className="text-[13px] text-muted-foreground">
                      {customer.orders.length} transaksi
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground max-sm:hidden"
                  />
                </button>
              </li>
            ))}
          </ul>
          {list.length > limit && (
            <Button
              variant="ghost"
              className="h-12 w-full rounded-none border-t"
              onClick={() => setLimit(limit + STEP)}
            >
              Tampilkan lagi ({list.length - limit})
            </Button>
          )}
        </Card>
      )}
      <p className="px-1 text-sm text-muted-foreground">
        Dihitung dari transaksi lunas {DAYS} hari terakhir yang mencantumkan
        nama atau nomor WhatsApp.
      </p>
      {open && <CustomerDetail customer={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
