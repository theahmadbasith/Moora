import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Copy,
  GripVertical,
  ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import BannerView from '@/banner/BannerView';
import { readBanner } from '@/banner/read';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import { useOutletScope } from '@/data/scope';
import { jakartaDate } from '@/domain/dates';
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  dbWriteMany,
  useDbQuery,
  useDbTable,
  type Banner,
  type Outlet,
} from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';

const EDITOR = '/admin/self-order/banners/';
const fail = (error: unknown) => {
  toast.error((error as Error).message || 'Gagal disimpan. Coba lagi.');
};
const day = (iso: string): string =>
  new Date(`${iso}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });

function stateOf(banner: Banner): { label: string; tone: Tone } {
  const today = jakartaDate();
  if (!banner.isActive) return { label: 'Disembunyikan', tone: 'netral' };
  if (banner.endsAt && banner.endsAt < today)
    return { label: 'Berakhir', tone: 'merah' };
  if (banner.startsAt && banner.startsAt > today)
    return { label: 'Terjadwal', tone: 'kuning' };
  return { label: 'Tampil', tone: 'hijau' };
}
function schedule({ startsAt, endsAt }: Banner): string {
  if (startsAt && endsAt) return `${day(startsAt)} - ${day(endsAt)}`;
  if (endsAt) return `Sampai ${day(endsAt)}`;
  return startsAt ? `Mulai ${day(startsAt)}` : 'Tanpa batas waktu';
}

export default function BannerPromo() {
  const edit = usePermissions().canEdit('selfOrder');
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const { rows: all, loading } = useDbTable<Banner>('banners');
  const [remove, setRemove] = useState<Banner | null>(null);
  const [copying, setCopying] = useState('');
  const navigate = useNavigate();
  // Akun outlet melihat banner umum juga, tetapi hanya mengubah miliknya.
  const list = useMemo(
    () =>
      all
        .filter(
          (banner) =>
            !scope || !banner.outletId || String(banner.outletId) === scope,
        )
        .sort(
          (a, b) =>
            (a.order ?? 999) - (b.order ?? 999) ||
            String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
        ),
    [all, scope],
  );
  const owns = (banner: Banner) =>
    edit && (!scope || String(banner.outletId) === scope);
  const move = (from: number, to: number) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    dbWriteMany(
      'banners',
      next
        .map((banner, order) => ({ banner, order }))
        .filter(({ banner }) => owns(banner))
        .map(({ banner, order }) => ({ id: banner.id!, data: { order } })),
    ).catch(fail);
  };
  const drag = useDragOrder(move);
  const duplicate = async (banner: Banner) => {
    setCopying(String(banner.id));
    const { id: _id, createdAt: _createdAt, ...rest } = banner;
    const design = readBanner(banner);
    try {
      await dbInsert('banners', {
        ...rest,
        title: `${design.name} (salinan)`,
        design: JSON.stringify({ ...design, name: `${design.name} (salinan)` }),
        version: 3,
        isActive: false,
        createdAt: new Date().toISOString(),
        outletId: scope ?? banner.outletId ?? null,
      });
      toast.success('Banner disalin dan belum ditampilkan.');
    } catch (error) {
      fail(error);
    } finally {
      setCopying('');
    }
  };
  const shown = list.filter(
    (banner) => stateOf(banner).label === 'Tampil',
  ).length;

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {list.length
            ? `${shown} dari ${list.length} banner sedang tampil di halaman depan self order.`
            : 'Banner tampil di halaman depan self order.'}
        </p>
        {edit && list.length > 0 && (
          <Button
            className="h-12 shrink-0"
            onClick={() => navigate(`${EDITOR}new`)}
          >
            <Plus />
            Buat banner
          </Button>
        )}
      </div>
      {loading && (
        <div
          role="status"
          aria-label="Memuat banner"
          className="grid gap-4 lg:grid-cols-2"
        >
          {[1, 2].map((key) => (
            <div
              key={key}
              className="aspect-[2/1] animate-pulse rounded-2xl bg-muted"
            />
          ))}
        </div>
      )}
      {!loading && !list.length && (
        <EmptyState
          icon={ImageIcon}
          title="Belum ada banner"
          note="Pilih templat, ganti tulisannya, lalu simpan."
          action={
            edit && (
              <Button className="h-12" onClick={() => navigate(`${EDITOR}new`)}>
                <Plus />
                Buat banner
              </Button>
            )
          }
        />
      )}
      <ul className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {list.map((banner, index) => {
          const design = readBanner(banner);
          const name = design.name || `Banner ${index + 1}`;
          const state = stateOf(banner);
          const mine = owns(banner);
          return (
            <li
              key={String(banner.id)}
              {...drag.item(index)}
              className={cn('min-w-0 rounded-2xl', TARGET)}
            >
              <Card className="overflow-hidden">
                <button
                  type="button"
                  disabled={!mine}
                  aria-label={`Buka ${name}`}
                  className="grid aspect-[21/9] w-full place-items-center overflow-hidden bg-muted"
                  onClick={() => navigate(EDITOR + banner.id)}
                >
                  {/* Banner tegak diperkecil supaya semua kartu sama tinggi. */}
                  <span
                    className={cn('block', !banner.isActive && 'opacity-45')}
                    style={{
                      width: `${Math.min(1, (9 / 21) * ratioOf(design.ratio)) * 100}%`,
                    }}
                  >
                    <BannerView design={design} />
                  </span>
                </button>
                <div className="flex items-center gap-3 px-4 pt-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-snug">
                      {name}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {banner.outletId
                        ? (outlets.find(
                            (outlet) =>
                              String(outlet.id) === String(banner.outletId),
                          )?.name ?? 'Outlet lain')
                        : 'Semua outlet'}
                    </p>
                  </div>
                  <StatusPill tone={state.tone}>{state.label}</StatusPill>
                  <Switch
                    aria-label={`Tampilkan ${name}`}
                    checked={!!banner.isActive}
                    disabled={!mine}
                    onCheckedChange={(isActive) => {
                      dbUpdate('banners', banner.id!, { isActive }).catch(fail);
                    }}
                  />
                </div>
                <p className="flex items-center gap-2 px-4 pb-3 pt-1.5 text-sm text-muted-foreground">
                  <CalendarDays
                    aria-hidden="true"
                    className="size-4 shrink-0"
                  />
                  {schedule(banner)}
                </p>
                {mine && (
                  <div className="flex items-center border-t p-1">
                    <span {...drag.handle(index)} className={HANDLE}>
                      <GripVertical className="size-5" />
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Naikkan ${name}`}
                      disabled={!index}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Turunkan ${name}`}
                      disabled={index === list.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <span className="flex-1" />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Salin ${name}`}
                      disabled={!!copying}
                      onClick={() => void duplicate(banner)}
                    >
                      {copying === String(banner.id) ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Copy />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Ubah ${name}`}
                      onClick={() => navigate(EDITOR + banner.id)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 text-destructive hover:text-destructive"
                      aria-label={`Hapus ${name}`}
                      onClick={() => setRemove(banner)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      {remove && (
        <ConfirmDialog
          title="Hapus banner ini?"
          note="Desainnya terhapus permanen. Untuk menyimpannya, cukup matikan tombol tampilnya."
          done="Banner dihapus."
          onConfirm={() => dbDelete('banners', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}
const ratioOf = (ratio: string): number => {
  const [w, h] = ratio.split(':').map(Number);
  return w / h;
};
