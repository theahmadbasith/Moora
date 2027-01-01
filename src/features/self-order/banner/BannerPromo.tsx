import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import BannerView from '@/components/BannerView';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useOutletScope } from '@/data/scope';
import { plainText, readBanner } from '@/domain/banner';
import { dbDelete, dbUpdate, dbWriteMany, useDbQuery, type Banner, type Outlet } from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';

const EDITOR = '/admin/self-order/banners/';
const fail = (e: unknown) => { toast.error((e as Error).message || 'Gagal disimpan. Coba lagi.'); };

export default function BannerPromo() {
  const edit = usePermissions().canEdit('selfOrder');
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const all = useDbQuery<Banner>('banners');
  const [remove, setRemove] = useState<Banner | null>(null);
  const navigate = useNavigate();
  // Akun outlet melihat banner umum juga, tetapi hanya mengubah miliknya.
  const list = useMemo(() => all.filter(b => !scope || !b.outletId || String(b.outletId) === scope).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))), [all, scope]);
  const owns = (b: Banner) => edit && (!scope || String(b.outletId) === scope);
  const move = (from: number, to: number) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    dbWriteMany('banners', next.map((b, order) => ({ b, order })).filter(({ b }) => owns(b)).map(({ b, order }) => ({ id: b.id!, data: { order } }))).catch(fail);
  };
  const drag = useDragOrder(move);
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Tampil di halaman depan self order, berurutan dari atas.</p>{edit && <Button className="h-12" onClick={() => navigate(`${EDITOR}new`)}><Plus />Buat banner</Button>}</div>
      {!list.length ? <p className="rounded-2xl border border-dashed p-14 text-center text-sm text-muted-foreground">Belum ada banner. Halaman depan self order langsung menampilkan menu.</p> : (
        <ul className="grid gap-4 lg:grid-cols-2">{list.map((b, i) => {
          const name = plainText(b.title ?? '') || `banner ${i + 1}`;
          return (
            <li key={String(b.id)} {...drag.item(i)} className={cn('overflow-hidden rounded-2xl border bg-card', TARGET)}>
              <BannerView design={readBanner(b)} className={b.isActive ? '' : 'opacity-40'} />
              <div className="flex flex-wrap items-center gap-2 p-3">
                {owns(b) && <span {...drag.handle(i)} className={HANDLE}><GripVertical className="size-5" /></span>}
                <label className="flex min-h-11 min-w-40 flex-1 items-center gap-3 text-sm"><Switch aria-label={`Tampilkan ${name}`} checked={!!b.isActive} disabled={!owns(b)} onCheckedChange={isActive => { dbUpdate('banners', b.id!, { isActive }).catch(fail); }} /><span><b className="block font-medium">{b.isActive ? 'Tampil' : 'Disembunyikan'}</b><span className="text-muted-foreground">{b.outletId ? outlets.find(o => String(o.id) === String(b.outletId))?.name ?? 'Outlet lain' : 'Semua outlet'}</span></span></label>
                {owns(b) && <div className="flex gap-1.5"><Button variant="ghost" className="size-11 p-0" aria-label={`Naikkan ${name}`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button variant="ghost" className="size-11 p-0" aria-label={`Turunkan ${name}`} disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button><Button variant="outline" className="size-11 p-0" aria-label={`Ubah ${name}`} onClick={() => navigate(EDITOR + b.id)}><Pencil /></Button><Button variant="outline" className="size-11 p-0 text-destructive" aria-label={`Hapus ${name}`} onClick={() => setRemove(b)}><Trash2 /></Button></div>}
              </div>
            </li>
          );
        })}</ul>
      )}
      {remove && <ConfirmDialog title="Hapus banner ini?" note="Desainnya terhapus permanen. Untuk menyimpannya, cukup matikan tombol Tampil." done="Banner dihapus." onConfirm={() => dbDelete('banners', remove.id!)} onClose={() => setRemove(null)} />}
    </div>
  );
}
