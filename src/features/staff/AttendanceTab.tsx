import { useEffect, useState } from 'react';
import { LogIn, LogOut, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { dropOldPhotos, markAbsent, useAttendance } from '@/data/attendance';
import { useOutletScope } from '@/data/scope';
import { openShift } from '@/domain/attendance';
import { jakartaDate } from '@/domain/dates';
import {
  durationText,
  PRESENCES,
  workMinutes,
  type Employee,
  type Presence,
} from '@/domain/payroll';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import AttendanceDetail from './AttendanceDetail';
import { clockText } from './clock-text';
import ClockDialog, { type ClockRequest } from './ClockDialog';

const TONE: Record<Presence, Tone> = {
  hadir: 'hijau',
  izin: 'kuning',
  sakit: 'kuning',
  alpa: 'merah',
};
const ABSENT = PRESENCES.filter((p) => p.value !== 'hadir') as {
  value: Exclude<Presence, 'hadir'>;
  label: string;
}[];
const DAY_MS = 86_400_000;

export default function AttendanceTab() {
  const { authData, canEdit, isAdmin } = usePermissions();
  const edit = canEdit('attendance');
  const scope = useOutletScope();
  const people = useDbQuery<Employee>('employees');
  const outlets = useDbQuery<Outlet>('outlets');
  const today = jakartaDate();
  const [date, setDate] = useState(today);
  const [outlet, setOutlet] = useState('');
  const [busy, setBusy] = useState('');
  const [asking, setAsking] = useState<ClockRequest | null>(null);
  const [detail, setDetail] = useState<Employee | null>(null);
  // Shift malam yang mulai kemarin masih harus bisa ditutup hari ini.
  const all = useAttendance(
    date === today ? jakartaDate(Date.parse(date) - DAY_MS) : date,
    date,
  );
  const rows = all.filter((row) => row.date === date);
  const byPerson = new Map(rows.map((row) => [row.employeeId, row]));
  const outletOf = (id: unknown) =>
    outlets.find((o) => String(o.id) === String(id));
  const list = people
    .filter(
      (p) =>
        (p.isActive || byPerson.has(p.id)) &&
        (!outlet || String(p.outletId) === outlet),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const present = list.filter(
    (p) => byPerson.get(p.id)?.status === 'hadir',
  ).length;
  const manager = authData.role !== 'kasir' && authData.role !== 'dapur';

  useEffect(() => {
    if (isAdmin)
      dropOldPhotos().catch((e) => console.warn('[absensi] foto lama', e));
  }, [isAdmin]);

  const absent = async (
    person: Employee,
    status: Exclude<Presence, 'hadir'>,
  ) => {
    setBusy(person.id);
    try {
      await markAbsent(
        person,
        status,
        authData.name || authData.username || '-',
      );
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker
          label="Tanggal absensi"
          max={today}
          className="w-full sm:w-56"
          value={date}
          onChange={setDate}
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
        <p className="text-sm text-muted-foreground sm:ml-auto">
          {present} dari {list.length} hadir
        </p>
      </div>
      {!list.length ? (
        <EmptyState
          icon={UserRound}
          title="Belum ada karyawan"
          note="Admin menambahkan karyawan di tab Karyawan, lalu namanya muncul di sini."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((person) => {
            const row = byPerson.get(person.id);
            const open = date === today ? openShift(all, person.id) : undefined;
            const late = open && open.date !== today ? open : undefined;
            return (
              <Card key={person.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{person.name}</h2>
                    <p className="truncate text-sm text-muted-foreground">
                      {[person.position, outletOf(person.outletId)?.name]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <StatusPill tone={row ? TONE[row.status] : 'netral'}>
                    {PRESENCES.find((p) => p.value === row?.status)?.label ??
                      'Belum absen'}
                  </StatusPill>
                </div>
                <div className="text-sm tabular-nums text-muted-foreground">
                  <p>
                    {row?.inAt
                      ? `Masuk ${clockText(row.inAt)}${row.outAt ? `, pulang ${clockText(row.outAt)}, ${durationText(workMinutes(row))}` : ''}`
                      : 'Jam masuk belum tercatat'}
                  </p>
                  {late && <p>Masuk kemarin {clockText(late.inAt!)}</p>}
                  {!!row?.fixes?.length && (
                    <p>Dikoreksi oleh {row.fixes.at(-1)!.by}</p>
                  )}
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2">
                  {edit && date === today && !person.loginEmail && (
                    <p className="col-span-2 rounded-xl bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                      PIN absen belum dibuat. Admin mengisinya di tab Karyawan.
                    </p>
                  )}
                  {edit && date === today && !!person.loginEmail && (
                    <>
                      <Button
                        className="h-11"
                        disabled={!!row?.inAt || row?.status === 'hadir'}
                        onClick={() =>
                          setAsking({
                            person,
                            side: 'in',
                            outletId: String(person.outletId),
                            date: today,
                          })
                        }
                      >
                        <LogIn />
                        Masuk
                      </Button>
                      <Button
                        variant="outline"
                        className="h-11"
                        disabled={!open}
                        onClick={() =>
                          setAsking({
                            person,
                            side: 'out',
                            outletId: String(open!.outletId),
                            date: open!.date,
                          })
                        }
                      >
                        <LogOut />
                        Pulang
                      </Button>
                    </>
                  )}
                  {edit &&
                    date === today &&
                    !row?.inAt &&
                    row?.status !== 'hadir' && (
                      <SelectBox
                        label={`Tidak hadir ${person.name}`}
                        className="col-span-2"
                        placeholder="Tidak hadir"
                        disabled={busy === person.id}
                        value={
                          (row?.status ?? '') as Exclude<Presence, 'hadir'>
                        }
                        onChange={(status) => void absent(person, status)}
                        options={ABSENT}
                      />
                    )}
                  {manager && (row || edit) && (
                    <Button
                      variant="outline"
                      className="col-span-2 h-11"
                      aria-label={`Bukti dan koreksi ${person.name}`}
                      onClick={() => setDetail(person)}
                    >
                      Bukti dan koreksi
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {asking && (
        <ClockDialog
          request={asking}
          outlet={outletOf(asking.outletId)}
          onClose={() => setAsking(null)}
        />
      )}
      {detail && (
        <AttendanceDetail
          person={detail}
          row={byPerson.get(detail.id)}
          date={date}
          outlet={outletOf(
            byPerson.get(detail.id)?.outletId ?? detail.outletId,
          )}
          canFix={edit}
          by={authData.name || authData.username || '-'}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
