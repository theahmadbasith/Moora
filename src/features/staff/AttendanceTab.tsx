import { useState } from 'react';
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
import { saveAttendance, useAttendance } from '@/data/back-office';
import { useOutletScope } from '@/data/scope';
import { jakartaDate } from '@/domain/dates';
import {
  durationText,
  PRESENCES,
  workMinutes,
  type Attendance,
  type Employee,
  type Presence,
} from '@/domain/payroll';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  });
const TONE: Record<Presence, Tone> = {
  hadir: 'hijau',
  izin: 'kuning',
  sakit: 'kuning',
  alpa: 'merah',
};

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
  const rows = useAttendance(date, date);
  const byPerson = new Map(rows.map((row) => [row.employeeId, row]));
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

  const save = async (person: Employee, part: Partial<Attendance>) => {
    const old = byPerson.get(person.id);
    setBusy(person.id);
    try {
      await saveAttendance(
        {
          employeeId: person.id,
          outletId: old?.outletId ?? person.outletId,
          date,
          status: old?.status ?? 'hadir',
          inAt: old?.inAt ?? null,
          outAt: old?.outAt ?? null,
          note: old?.note ?? '',
          ...part,
        },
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
            const minutes = row ? workMinutes(row) : 0;
            // Jam masuk yang sudah tercatat hanya bisa dikoreksi admin.
            const locked = !isAdmin && !!row?.inAt;
            return (
              <Card key={person.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{person.name}</h2>
                    <p className="truncate text-sm text-muted-foreground">
                      {[
                        person.position,
                        outlets.find(
                          (o) => String(o.id) === String(person.outletId),
                        )?.name,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <StatusPill tone={row ? TONE[row.status] : 'netral'}>
                    {PRESENCES.find((p) => p.value === row?.status)?.label ??
                      'Belum absen'}
                  </StatusPill>
                </div>
                <p className="text-sm tabular-nums text-muted-foreground">
                  {row?.inAt
                    ? `Masuk ${clock(row.inAt)}${row.outAt ? `, pulang ${clock(row.outAt)}, ${durationText(minutes)}` : ''}`
                    : 'Jam masuk belum tercatat'}
                </p>
                {edit && (
                  <div className="grid grid-cols-2 gap-2">
                    {date === today && (
                      <>
                        <Button
                          className="h-11"
                          disabled={busy === person.id || !!row?.inAt}
                          onClick={() =>
                            save(person, {
                              status: 'hadir',
                              inAt: new Date().toISOString(),
                            })
                          }
                        >
                          <LogIn />
                          Masuk
                        </Button>
                        <Button
                          variant="outline"
                          className="h-11"
                          disabled={
                            busy === person.id || !row?.inAt || !!row.outAt
                          }
                          onClick={() =>
                            save(person, { outAt: new Date().toISOString() })
                          }
                        >
                          <LogOut />
                          Pulang
                        </Button>
                      </>
                    )}
                    <SelectBox
                      label={`Kehadiran ${person.name}`}
                      className="col-span-2"
                      placeholder="Pilih kehadiran"
                      disabled={locked || busy === person.id}
                      value={(row?.status ?? '') as Presence}
                      onChange={(status) =>
                        save(
                          person,
                          status === 'hadir'
                            ? { status }
                            : { status, inAt: null, outAt: null },
                        )
                      }
                      options={PRESENCES}
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
