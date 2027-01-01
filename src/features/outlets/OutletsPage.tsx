import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { List, Map as MapIcon, MapPin, Pencil, Plus, Store, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { dbInsert, dbUpdate, useDbQuery, useDbTable, type Brand, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { listAccounts, type Account } from '@/data/accounts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { mapsUrl, pointOf } from '@/domain/geo';
import { channelName, activeChannels } from '@/domain/channels';
import { SERVICE_MODES, serviceMode } from '@/domain/service-mode';
import { openExternal } from '@/lib/native';
import OutletEditor from './OutletEditor';

const OutletMap = lazy(() => import('./OutletMap'));

function BrandDialog({ brand, onClose }: { brand: Brand | null; onClose: () => void }) {
  const [name, setName] = useState(brand?.name ?? '');
  const [color, setColor] = useState(brand?.color ?? '#0567c4');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) { toast.error('Nama merek wajib diisi.'); return; }
    setSaving(true);
    try {
      const data = { name: name.trim(), color, isActive: true };
      if (brand?.id) await dbUpdate('brands', brand.id, data);
      else await dbInsert('brands', { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
      toast.success('Merek disimpan.');
      onClose();
    } catch { toast.error('Gagal menyimpan merek. Coba lagi.'); } finally { setSaving(false); }
  };
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{brand ? 'Ubah merek' : 'Merek baru'}</DialogTitle><DialogDescription>Satu merek bisa punya banyak outlet dengan menu berbeda.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
          <div className="space-y-1.5"><Label htmlFor="brand-name">Nama merek</Label><Input id="brand-name" className="h-11" value={name} onChange={e => setName(e.target.value)} placeholder="Teh Warga" /></div>
          <input type="color" aria-label="Warna merek" value={color} onChange={e => setColor(e.target.value)} className="h-11 w-14 rounded-lg border bg-card p-1" />
        </div>
        <DialogFooter><Button className="h-11" onClick={save} disabled={saving}>Simpan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function OutletsPage() {
  const { canEdit } = usePermissions();
  const editable = canEdit('outlets');
  const { rows: brands, loading } = useDbTable<Brand>('brands');
  const outlets = useDbQuery<Outlet>('outlets');
  const [showMap, setShowMap] = useState(false);
  const pins = outlets.flatMap(o => { const point = pointOf(o); return point ? [{ id: String(o.id), name: o.name, point, color: brands.find(b => String(b.id) === String(o.brandId))?.color }] : []; });
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [brandDialog, setBrandDialog] = useState<{ brand: Brand | null } | null>(null);
  const [editor, setEditor] = useState<{ outlet: Outlet | null; brandId?: string } | null>(null);
  const loadAccounts = () => listAccounts().then(setAccounts).catch(e => toast.error(e.message));
  useEffect(() => { void loadAccounts(); }, []);

  const groups = useMemo(() => {
    const known = new Set(brands.map(b => String(b.id)));
    const list = brands.map(brand => ({ brand, items: outlets.filter(o => String(o.brandId) === String(brand.id)) }));
    const orphans = outlets.filter(o => !o.brandId || !known.has(String(o.brandId)));
    return orphans.length ? [...list, { brand: null, items: orphans }] : list;
  }, [brands, outlets]);

  const openEditor = (outlet: Outlet | null, brandId?: string) => {
    if (!brands.length) { toast.error('Buat merek terlebih dahulu.'); setBrandDialog({ brand: null }); return; }
    // Tanpa daftar akun, akun yang sudah ada akan terlihat seolah belum dibuat.
    if (!accounts) { toast.error('Daftar akun belum termuat. Periksa koneksi lalu coba lagi.'); void loadAccounts(); return; }
    setEditor({ outlet, brandId });
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{brands.length} merek, {outlets.length} outlet</p>
        <div className="flex gap-2">
          {pins.length > 0 && <Button variant="outline" className="h-11" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>{showMap ? <List /> : <MapIcon />}{showMap ? 'Daftar' : 'Peta'}</Button>}
          {editable && <>
            <Button variant="outline" className="h-11" onClick={() => setBrandDialog({ brand: null })}><Plus />Merek</Button>
            <Button className="h-11" onClick={() => openEditor(null)}><Plus />Outlet</Button>
          </>}
        </div>
      </div>

      {showMap && <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-xl bg-muted" />}><OutletMap className="h-[60vh]" pins={pins} onOpen={id => { const o = outlets.find(x => String(x.id) === id); if (o && editable) openEditor(o); }} /></Suspense>}
      {loading && <div aria-label="Memuat outlet" className="h-48 animate-pulse rounded-2xl bg-muted" />}
      {!loading && groups.length === 0 && (
        <div className="rounded-2xl border border-dashed p-12 text-center">
          <Store className="mx-auto mb-3 size-10 text-muted-foreground" />
          <p className="font-semibold">Belum ada merek dan outlet</p>
          <p className="text-sm text-muted-foreground">Mulai dari merek, lalu tambahkan outletnya.</p>
        </div>
      )}
      {groups.map(({ brand, items }) => (
        <section key={brand?.id ?? 'none'} className="rounded-2xl border bg-card shadow-sm overflow-hidden">
          <header className="flex items-center gap-3 p-4 border-b">
            <span className="size-10 rounded-xl grid place-items-center text-white font-bold" style={{ background: brand?.color ?? '#64748b' }}>{brand?.name[0]?.toUpperCase() ?? '?'}</span>
            <div className="flex-1 min-w-0">
              <h2 className="font-bold truncate">{brand?.name ?? 'Belum punya merek'}</h2>
              <p className="text-xs text-muted-foreground">{brand ? `${items.length} outlet` : 'Buka tiap outlet untuk memilih mereknya'}</p>
            </div>
            {editable && brand && <>
              <Button variant="ghost" size="icon" className="size-11" aria-label={`Ubah merek ${brand.name}`} onClick={() => setBrandDialog({ brand })}><Pencil className="size-4" /></Button>
              <Button variant="outline" className="h-11 gap-2" onClick={() => openEditor(null, String(brand.id))}><Plus className="size-4" /><span className="hidden sm:inline">Tambah outlet</span></Button>
            </>}
          </header>
          <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map(o => {
              const users = accounts?.filter(a => a.outletIds.includes(String(o.id))) ?? [];
              return (
                <li key={o.id} className="rounded-xl border p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="font-semibold truncate">{o.name}</p><p className="text-xs font-mono text-muted-foreground">{o.code || 'Tanpa kode'}</p></div>
                    <Badge variant={o.isActive === false ? 'secondary' : 'default'}>{o.isActive === false ? 'Nonaktif' : 'Aktif'}</Badge>
                  </div>
                  <p className="flex gap-2 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" /><span>{o.address || 'Alamat belum diisi'}{pointOf(o) && <button type="button" className="ml-2 font-medium text-primary" onClick={() => void openExternal(mapsUrl(pointOf(o)!))}>Buka peta</button>}</span></p>
                  <p className="flex gap-2 text-sm text-muted-foreground"><UserRound className="mt-0.5 size-4 shrink-0" />{accounts ? users.map(u => u.username).join(', ') || 'Belum ada akun' : 'Memuat akun...'}</p>
                  <p className="flex flex-wrap gap-1.5">{[SERVICE_MODES.find(m => m.id === serviceMode(o))!.name, o.kitchenEnabled && 'Dapur', o.selfOrderEnabled && 'Self order', ...activeChannels(o.channels).map(channelName)].filter(Boolean).map(label => <Badge key={String(label)} variant="outline">{label}</Badge>)}</p>
                  {editable && <Button variant="outline" aria-label={`Atur ${o.name}`} className="w-full h-11" onClick={() => openEditor(o)}>Atur outlet, akun & menu</Button>}
                </li>
              );
            })}
            {items.length === 0 && <li className="text-sm text-muted-foreground">Belum ada outlet di merek ini.</li>}
          </ul>
        </section>
      ))}

      {brandDialog && <BrandDialog brand={brandDialog.brand} onClose={() => setBrandDialog(null)} />}
      {editor && <OutletEditor outlet={editor.outlet} defaultBrandId={editor.brandId} brands={brands} outlets={outlets} accounts={accounts ?? []} onClose={() => setEditor(null)} onSaved={loadAccounts} />}
    </div>
  );
}
