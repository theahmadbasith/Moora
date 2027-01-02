import { useMemo, useState } from 'react';
import {
  AlarmClock,
  CircleCheck,
  FileClock,
  HandCoins,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import {
  Card,
  EmptyState,
  SectionCard,
  StatCard,
  StatGrid,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { asReceivable } from '@/data/back-office';
import { useOutletScope } from '@/data/scope';
import { jakartaDate } from '@/domain/dates';
import {
  agingOf,
  owedOf,
  paidOf,
  stateOf,
  type Receivable,
  type ReceivableState,
} from '@/domain/receivable';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import ReceivableDetail from './ReceivableDetail';
import ReceivableForm from './ReceivableForm';
import { shortDay } from './short-day';

const LOOK: Record<ReceivableState, { label: string; tone: Tone }> = {
  berjalan: { label: 'Belum lunas', tone: 'kuning' },
  lewat: { label: 'Lewat tempo', tone: 'merah' },
  lunas: { label: 'Lunas', tone: 'hijau' },
  batal: { label: 'Dibatalkan', tone: 'netral' },
};
type Filter = 'tagih' | 'lunas' | 'batal';
const PAGE = 60;

export default function Receivables() {
  const edit = usePermissions().canEdit('receivables');
  const scope = useOutletScope();
  const raw = useDbQuery<Receivable>('receivables');
  const outlets = useDbQuery<Outlet>('outlets');
  const [filter, setFilter] = useState<Filter>('tagih');
  const [outlet, setOutlet] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const today = jakartaDate();

  const all = useMemo(
    () =>
      raw
        .map(asReceivable)
        .filter((r) => !outlet || String(r.outletId) === outlet),
    [raw, outlet],
  );
  const shown = useMemo(() => {
    const word = search.trim().toLowerCase();
    return all
      .filter((r) => {
        const state = stateOf(r, today);
        return (
          (filter === 'tagih'
            ? state === 'berjalan' || state === 'lewat'
            : state === filter) &&
          (!word ||
            [r.customer, r.number, r.phone].some((v) =>
              v?.toLowerCase().includes(word),
            ))
        );
      })
      .sort((a, b) =>
        filter === 'tagih'
          ? (a.dueDate || a.date).localeCompare(b.dueDate || b.date)
          : b.date.localeCompare(a.date),
      );
  }, [all, filter, search, today]);
  const unpaid = all.filter((r) => owedOf(r) > 0);
  const late = unpaid.filter((r) => stateOf(r, today) === 'lewat');
  const sum = (rows: Receivable[]) => rows.reduce((n, r) => n + owedOf(r), 0);
  const count = (...states: ReceivableState[]) =>
    all.filter((r) => states.includes(stateOf(r, today))).length;
  const nameOf = (id: string) =>
    outlets.find((o) => String(o.id) === String(id))?.name ?? '-';
  const detail = all.find((r) => r.id === open);

  return (
    <div className="space-y-4 pb-10">
      <StatGrid>
        <StatCard
          icon={HandCoins}
          label="Belum dibayar"
          value={rp(sum(unpaid))}
          note={`${unpaid.length} nota`}
        />
        <StatCard
          icon={AlarmClock}
          tone="merah"
          label="Lewat jatuh tempo"
          value={rp(sum(late))}
          note={`${late.length} nota`}
        />
        <StatCard
          icon={CircleCheck}
          tone="hijau"
          label="Sudah diterima"
          value={rp(all.reduce((n, r) => n + paidOf(r), 0))}
          note="Dari semua piutang"
        />
      </StatGrid>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Status piutang"
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setLimit(PAGE);
          }}
          options={[
            {
              value: 'tagih',
              label: 'Ditagih',
              count: count('berjalan', 'lewat'),
            },
            { value: 'lunas', label: 'Lunas', count: count('lunas') },
            { value: 'batal', label: 'Dibatalkan', count: count('batal') },
          ]}
        />
        <SearchField
          className="min-w-[12rem] flex-1"
          label="Cari pelanggan atau nomor nota"
          placeholder="Cari pelanggan atau nomor nota"
          value={search}
          onChange={setSearch}
        />
        {!scope && outlets.length > 1 && (
          <SelectBox
            label="Outlet"
            className="sm:w-56"
            value={outlet}
            onChange={setOutlet}
            options={optionsOf(outlets, 'Semua outlet')}
          />
        )}
        {edit && (
          <Button className="h-12 max-sm:w-full" onClick={() => setForm(true)}>
            <Plus />
            Catat piutang
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {!shown.length ? (
          <EmptyState
            icon={FileClock}
            title={
              filter === 'tagih' ? 'Tidak ada yang perlu ditagih' : 'Kosong'
            }
            note="Catat piutang saat pelanggan mengambil barang dulu dan membayar kemudian."
          />
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y">
              {shown.slice(0, limit).map((r) => {
                const look = LOOK[stateOf(r, today)];
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setOpen(r.id)}
                      className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-accent/60"
                    >
                      <span className="min-w-0 flex-1">
                        <b className="block truncate">
                          {r.customer || 'Tanpa nama'}
                        </b>
                        <span className="block truncate text-[13px] text-muted-foreground">
                          {[
                            r.number,
                            nameOf(r.outletId),
                            r.dueDate
                              ? `tempo ${shortDay(r.dueDate)}`
                              : shortDay(r.date),
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <b className="tabular-nums">
                          {rp(filter === 'tagih' ? owedOf(r) : r.total)}
                        </b>
                        <StatusPill tone={look.tone}>{look.label}</StatusPill>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {shown.length > limit && (
              <Button
                variant="ghost"
                className="h-12 w-full rounded-none border-t"
                onClick={() => setLimit(limit + PAGE)}
              >
                Tampilkan lagi, sisa {shown.length - limit}
              </Button>
            )}
          </Card>
        )}
        <SectionCard
          title="Umur piutang"
          note="Dihitung dari jatuh tempo, atau tanggal nota bila tidak ada tempo."
        >
          <ul className="space-y-2.5 text-sm">
            {agingOf(all, today).map((row) => (
              <li key={row.label} className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {row.label}
                  {row.count > 0 && `, ${row.count} nota`}
                </span>
                <b className="shrink-0 tabular-nums">{rp(row.total)}</b>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
      {form && (
        <ReceivableForm
          outlets={outlets}
          scope={scope}
          onClose={() => setForm(false)}
        />
      )}
      {detail && (
        <ReceivableDetail
          row={detail}
          outlet={nameOf(detail.outletId)}
          edit={edit}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
