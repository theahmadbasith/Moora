import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Banknote, ChevronRight, Clock, Loader2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { useOutletScope } from '@/data/scope';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import CloseShift from './shift/CloseShift';
import RunningShift from './shift/RunningShift';
import { gapText, gapTone, when } from './shift/shift-text';
import { OpenShiftDialog } from './shift/ShiftDialogs';
import ShiftReport from './shift/ShiftReport';
import {
  useShiftActions,
  useShifts,
  useShiftSummary,
  type Shift,
} from './shift/use-shift';

const PAGE = 20;

export default function Shifts() {
  const locked = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets').filter(
    (outlet) => outlet.isActive !== false,
  );
  const sent = (useLocation().state as { outletId?: string } | null)?.outletId;
  const [chosen, setChosen] = useState(
    () => sent ?? localStorage.getItem('moora_active_outlet_id') ?? '',
  );
  const outlet =
    outlets.find((item) => String(item.id) === (locked ?? chosen)) ??
    (locked ? undefined : outlets[0]);
  return (
    <div className="space-y-4 pb-10">
      {!locked && outlets.length > 1 && (
        <SelectBox
          label="Outlet"
          className="sm:w-72"
          placeholder="Pilih outlet"
          value={outlet ? String(outlet.id) : ''}
          onChange={setChosen}
          options={optionsOf(outlets)}
        />
      )}
      {outlet && (
        <OutletShifts
          key={outlet.id}
          outlet={{ id: String(outlet.id), name: outlet.name }}
        />
      )}
    </div>
  );
}

function OutletShifts({ outlet }: { outlet: { id: string; name: string } }) {
  const { shifts, open, loading } = useShifts(outlet.id);
  const { canManage } = useShiftActions();
  const [opening, setOpening] = useState(false);
  const [report, setReport] = useState<Shift | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const closed = shifts.filter((shift) => shift.status === 'closed');

  if (loading)
    return (
      <div
        role="status"
        aria-label="Memuat shift"
        className="grid place-items-center py-24"
      >
        <Loader2 className="size-7 animate-spin text-muted-foreground" />
      </div>
    );
  return (
    <>
      {open ? (
        <OpenShift key={open.id} shift={open} onClosed={setReport} />
      ) : (
        canManage && (
          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <span
              aria-hidden="true"
              className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"
            >
              <Wallet className="size-7" />
            </span>
            <div className="flex-1">
              <h2 className="text-lg font-semibold">Shift belum dibuka</h2>
              <p className="text-sm text-muted-foreground">
                Penjualan tetap tersimpan, tetapi uang laci baru bisa dicocokkan
                setelah shift dibuka.
              </p>
            </div>
            <Button className="h-12 px-6" onClick={() => setOpening(true)}>
              Buka shift
            </Button>
          </Card>
        )
      )}

      <section>
        <h2 className="mb-2.5 px-1 font-semibold">Riwayat shift</h2>
        {!closed.length ? (
          <EmptyState
            icon={Clock}
            title="Belum ada shift yang ditutup"
            note="Ringkasan tiap shift tersimpan di sini setelah ditutup."
          />
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y">
              {closed.slice(0, limit).map((shift) => (
                <ClosedShift
                  key={shift.id}
                  shift={shift}
                  onOpen={() => setReport(shift)}
                />
              ))}
            </ul>
            {closed.length > limit && (
              <Button
                variant="ghost"
                className="h-12 w-full rounded-none border-t"
                onClick={() => setLimit(limit + PAGE)}
              >
                Tampilkan lagi
              </Button>
            )}
          </Card>
        )}
      </section>

      {opening && (
        <OpenShiftDialog
          outlet={outlet}
          lastCash={closed[0]?.countedCash}
          onClose={() => setOpening(false)}
        />
      )}
      {report?.summary && (
        <ShiftReport
          shift={report}
          summary={report.summary}
          onClose={() => setReport(null)}
        />
      )}
    </>
  );
}

/** Ringkasan dan formulir tutup memakai hitungan yang sama, jadi keduanya dibaca sekali di sini. */
function OpenShift({
  shift,
  onClosed,
}: {
  shift: Shift;
  onClosed: (shift: Shift) => void;
}) {
  const { summary, loading } = useShiftSummary(shift);
  const { canManage } = useShiftActions();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_25rem]">
      <RunningShift shift={shift} summary={summary} loading={loading} />
      {canManage && (
        <CloseShift
          shift={shift}
          summary={summary}
          loading={loading}
          onClosed={onClosed}
        />
      )}
    </div>
  );
}

function ClosedShift({ shift, onOpen }: { shift: Shift; onOpen: () => void }) {
  const gap = (shift.countedCash ?? 0) - (shift.expectedCash ?? 0);
  const people =
    shift.openedBy === shift.closedBy
      ? shift.openedBy
      : `${shift.openedBy}, ditutup ${shift.closedBy}`;
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent"
        disabled={!shift.summary}
        onClick={onOpen}
      >
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary max-sm:hidden"
        >
          <Banknote className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-sm font-semibold leading-snug">
            {when(shift.openedAt)} sampai {when(shift.closedAt)}
          </b>
          <span className="block truncate text-sm text-muted-foreground">
            {people}
          </span>
          {shift.notes && (
            <span className="block truncate text-sm text-muted-foreground">
              {shift.notes}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <b className="tabular-nums">
            {rp(shift.summary?.sales ?? shift.countedCash)}
          </b>
          <StatusPill tone={gapTone(gap)}>{gapText(gap)}</StatusPill>
        </span>
        {shift.summary && (
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        )}
      </button>
    </li>
  );
}
