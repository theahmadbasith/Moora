import { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SelectBox } from '@/components/ui/select-box';
import { attendancePhoto, fixAttendance } from '@/data/attendance';
import { distanceFrom, fixedTimes, readClock } from '@/domain/attendance';
import {
  PRESENCES,
  type Attendance,
  type Employee,
  type Presence,
} from '@/domain/payroll';
import type { Outlet } from '@/hooks/db-hooks';
import { clockText } from './clock-text';

const describe = (row?: Attendance): string => {
  if (!row) return 'Belum absen';
  const status = PRESENCES.find((p) => p.value === row.status)?.label ?? '';
  return [
    status,
    row.inAt && `masuk ${clockText(row.inAt)}`,
    row.outAt && `pulang ${clockText(row.outAt)}`,
  ]
    .filter(Boolean)
    .join(', ');
};

/** Foto disimpan di dokumen terpisah dan baru diambil saat dilihat. */
function Photo({ id, side }: { id: string; side: 'in' | 'out' }) {
  const [image, setImage] = useState<string | null>();
  useEffect(() => {
    let alive = true;
    attendancePhoto(id, side).then(
      (found) => {
        if (alive) setImage(found);
      },
      () => {
        if (alive) setImage(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [id, side]);
  return (
    <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-muted text-muted-foreground">
      {image ? (
        <img
          src={image}
          alt={side === 'in' ? 'Foto absen masuk' : 'Foto absen pulang'}
          className="size-full object-cover"
        />
      ) : image === undefined ? (
        <Loader2 className="size-6 animate-spin" />
      ) : (
        <span className="grid justify-items-center gap-1.5 text-sm">
          <ImageOff className="size-6" />
          Tidak ada foto
        </span>
      )}
    </div>
  );
}

/** Bukti absen dan koreksi admin. Setiap koreksi wajib beralasan dan jejaknya tetap tersimpan. */
export default function AttendanceDetail({
  person,
  row,
  date,
  outlet,
  canFix,
  by,
  onClose,
}: {
  person: Employee;
  row?: Attendance;
  date: string;
  outlet?: Outlet;
  canFix: boolean;
  by: string;
  onClose: () => void;
}) {
  const [f, setF] = useState(() => ({
    status: (row?.status ?? 'hadir') as Presence,
    from: row?.inAt ? clockText(row.inAt) : '',
    until: row?.outAt ? clockText(row.outAt) : '',
    reason: '',
  }));
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const from = f.from ? readClock(f.from) : '';
    const until = f.until ? readClock(f.until) : '';
    if (f.status === 'hadir' && (from === null || until === null))
      return void toast.error('Tulis jam seperti 08.00.');
    if (f.status === 'hadir' && until && !from)
      return void toast.error('Isi jam masuknya dulu.');
    setBusy(true);
    try {
      await fixAttendance(
        {
          employeeId: person.id,
          outletId: row?.outletId ?? person.outletId,
          date,
        },
        {
          status: f.status,
          ...(f.status === 'hadir'
            ? fixedTimes(date, from || '', until || '')
            : { inAt: null, outAt: null }),
        },
        {
          at: new Date().toISOString(),
          by,
          reason: f.reason.trim(),
          before: describe(row),
        },
      );
      toast.success('Koreksi disimpan.');
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  const proof = (side: 'in' | 'out') => {
    const at = side === 'in' ? row?.inAt : row?.outAt;
    if (!row || !at) return null;
    const away =
      side === 'in'
        ? distanceFrom(outlet, row.inLat, row.inLng)
        : distanceFrom(outlet, row.outLat, row.outLng);
    return (
      <div className="min-w-0 space-y-2">
        <Photo id={row.id} side={side} />
        <p className="text-sm">
          <b className="block tabular-nums">
            {side === 'in' ? 'Masuk' : 'Pulang'} {clockText(at)}
          </b>
          <span className="text-muted-foreground">
            {away ?? 'Lokasi tidak dicatat'}
          </span>
        </p>
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>{person.name}</DialogTitle>
          <DialogDescription>{describe(row)}</DialogDescription>
        </DialogHeader>
        {row?.inAt && (
          <div className="grid grid-cols-2 gap-3">
            {proof('in')}
            {proof('out')}
          </div>
        )}
        {!!row?.fixes?.length && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Riwayat koreksi</h3>
            <ul className="divide-y rounded-xl border text-sm">
              {row.fixes.map((fix) => (
                <li key={fix.at} className="p-3">
                  <p>{fix.reason}</p>
                  <p className="text-muted-foreground">
                    {fix.by},{' '}
                    {new Date(fix.at).toLocaleString('id-ID', {
                      timeZone: 'Asia/Jakarta',
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                    . Sebelumnya: {fix.before}.
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {canFix && (
          <form
            onSubmit={save}
            className="grid grid-cols-2 gap-4 border-t pt-4"
          >
            <Field label="Kehadiran" className="col-span-2">
              <SelectBox
                label="Kehadiran"
                value={f.status}
                onChange={(status) => setF({ ...f, status })}
                options={PRESENCES}
              />
            </Field>
            {f.status === 'hadir' &&
              (
                [
                  ['from', 'Jam masuk'],
                  ['until', 'Jam pulang'],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label} htmlFor={`fix-${key}`}>
                  <Input
                    id={`fix-${key}`}
                    inputMode="decimal"
                    maxLength={5}
                    placeholder="08.00"
                    className="h-12 text-base tabular-nums"
                    value={f[key]}
                    onChange={(e) => setF({ ...f, [key]: e.target.value })}
                  />
                </Field>
              ))}
            <Field
              label="Alasan koreksi"
              htmlFor="fix-reason"
              className="col-span-2"
            >
              <Input
                id="fix-reason"
                required
                minLength={3}
                maxLength={120}
                placeholder="Misalnya lupa absen pulang"
                className="h-12 text-base"
                value={f.reason}
                onChange={(e) => setF({ ...f, reason: e.target.value })}
              />
            </Field>
            <Button
              type="submit"
              className="col-span-2 h-12"
              disabled={busy || f.reason.trim().length < 3}
            >
              {busy && <Loader2 className="animate-spin" />}Simpan koreksi
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
