import { useMemo, useState } from 'react';
import { CalendarDays, Target } from 'lucide-react';
import MonthCalendar from '@/components/charts/MonthCalendar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, StatusPill, type Tone } from '@/components/ui/surface';
import { useDayStats } from '@/data/use-day-stats';
import { MONTHS } from '@/domain/calendar';
import {
  dayTotals,
  monthDates,
  monthPace,
  type MonthPace,
  type Pace,
} from '@/domain/target';
import type { Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import TargetDialog from './TargetDialog';

const PACE: Record<Pace, { label: string; tone: Tone }> = {
  tercapai: { label: 'Tercapai', tone: 'hijau' },
  sesuai: { label: 'Sesuai target', tone: 'hijau' },
  tertinggal: { label: 'Tertinggal', tone: 'kuning' },
  awal: { label: 'Baru dimulai', tone: 'netral' },
};

/** Target bulan ini untuk outlet yang sedang dilihat. Tersembunyi bila belum pernah diatur. */
export default function TargetCard({
  outlets,
  today,
}: {
  outlets: Outlet[];
  today: string;
}) {
  const { isAdmin } = usePermissions();
  const [editing, setEditing] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const aimed = outlets.filter((outlet) => Number(outlet.salesTarget) > 0);
  if (!aimed.length && !isAdmin) return null;
  return (
    <>
      {aimed.length ? (
        <Progress
          outlets={aimed}
          today={today}
          onEdit={isAdmin ? () => setEditing(true) : undefined}
          calendar={calendar}
          setCalendar={setCalendar}
        />
      ) : (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <Target className="size-5" />
          </span>
          <p className="min-w-0 flex-1 basis-48 text-sm">
            <b className="block text-base">Target penjualan</b>
            Lihat apakah penjualan bulan ini sudah sesuai rencana.
          </p>
          <Button
            variant="outline"
            className="h-11 max-sm:w-full"
            onClick={() => setEditing(true)}
          >
            Atur target
          </Button>
        </Card>
      )}
      {editing && (
        <TargetDialog outlets={outlets} onClose={() => setEditing(false)} />
      )}
    </>
  );
}

function Progress({
  outlets,
  today,
  onEdit,
  calendar,
  setCalendar,
}: {
  outlets: Outlet[];
  today: string;
  onEdit?: () => void;
  calendar: boolean;
  setCalendar: (open: boolean) => void;
}) {
  const dates = useMemo(() => monthDates(today), [today]);
  const { rows, loading } = useDayStats(dates[0], dates[dates.length - 1]);
  const ids = outlets.map((outlet) => String(outlet.id)).join(',');
  const days = useMemo(() => {
    const wanted = new Set(ids.split(','));
    return dayTotals(
      rows.filter((row) => wanted.has(row.outletId)),
      dates,
    );
  }, [rows, dates, ids]);
  const target = outlets.reduce(
    (total, outlet) => total + Number(outlet.salesTarget),
    0,
  );
  const pace = monthPace(target, days, today);
  const month = MONTHS[Number(today.slice(5, 7)) - 1];
  const even = Math.ceil(target / dates.length);

  return (
    <Card className="p-4 sm:p-5" aria-busy={loading}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="font-semibold">Target {month}</h2>
        {!loading && (
          <StatusPill tone={PACE[pace.pace].tone}>
            {PACE[pace.pace].label}
          </StatusPill>
        )}
        <div className="ml-auto flex gap-1">
          <Button
            variant="ghost"
            className="h-11"
            onClick={() => setCalendar(true)}
          >
            <CalendarDays />
            <span className="max-sm:sr-only">Per hari</span>
          </Button>
          {onEdit && (
            <Button
              variant="ghost"
              className="h-11 text-primary"
              onClick={onEdit}
            >
              Atur
            </Button>
          )}
        </div>
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums">
        {rp(pace.achieved)}
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          dari {rp(target)}
        </span>
      </p>
      <Bar pace={pace} />
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <Fact
          label="Perkiraan akhir bulan"
          value={
            pace.projection === null
              ? 'Menunggu data tiga hari'
              : rp(pace.projection)
          }
        />
        <Fact
          label="Perlu per hari"
          value={pace.perDay ? rp(pace.perDay) : 'Target sudah tercapai'}
        />
        <Fact label="Sisa hari" value={`${pace.daysLeft} hari`} />
      </dl>
      {outlets.length > 1 && (
        <OutletBars
          outlets={outlets}
          achieved={(id) =>
            rows
              .filter((row) => row.outletId === id)
              .reduce((total, row) => total + row.total, 0)
          }
        />
      )}
      <Dialog open={calendar} onOpenChange={setCalendar}>
        <DialogContent className="max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>
              Penjualan {month} {today.slice(0, 4)}
            </DialogTitle>
            <DialogDescription>
              {outlets.length === 1
                ? outlets[0].name
                : `${outlets.length} outlet yang punya target`}
            </DialogDescription>
          </DialogHeader>
          <MonthCalendar days={days} today={today} perDay={even} />
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** Garis tegak menunjukkan posisi yang wajar untuk hari ini. */
function Bar({ pace }: { pace: MonthPace }) {
  const percent = Math.round(pace.share * 100);
  return (
    <div className="relative mt-3">
      <div
        role="progressbar"
        aria-label="Kemajuan target"
        aria-valuenow={Math.min(100, percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${Math.min(100, percent)}%`,
            background: 'var(--series-1)',
          }}
        />
      </div>
      {pace.due > 0 && pace.due < 1 && (
        <span
          aria-hidden="true"
          className="absolute -top-1 h-5 w-0.5 rounded bg-foreground"
          style={{ left: `${pace.due * 100}%` }}
        />
      )}
      <p className="mt-2 text-sm text-muted-foreground">
        <b className="tabular-nums text-foreground">{percent}%</b> tercapai,{' '}
        {Math.round(pace.due * 100)}% bulan sudah berjalan
      </p>
    </div>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3 sm:block">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-semibold tabular-nums sm:mt-0.5 sm:text-base">
      {value}
    </dd>
  </div>
);

function OutletBars({
  outlets,
  achieved,
}: {
  outlets: Outlet[];
  achieved: (id: string) => number;
}) {
  const rows = outlets
    .map((outlet) => ({
      outlet,
      share: achieved(String(outlet.id)) / Number(outlet.salesTarget),
    }))
    .sort((a, b) => b.share - a.share);
  return (
    <ul className="mt-5 grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-2">
      {rows.map(({ outlet, share }) => (
        <li key={String(outlet.id)}>
          <p className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{outlet.name}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {Math.round(share * 100)}%
            </span>
          </p>
          <div
            aria-hidden="true"
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, share * 100)}%`,
                background: 'var(--series-1)',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
