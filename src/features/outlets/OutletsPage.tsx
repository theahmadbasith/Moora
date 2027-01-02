import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Settings2,
  Store,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  dbInsert,
  dbUpdate,
  useDbQuery,
  useDbTable,
  type Brand,
  type Outlet,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { listAccounts, type Account } from '@/data/accounts';
import { ColorPicker } from '@/components/ui/color-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { Card, EmptyState, StatusPill } from '@/components/ui/surface';
import { badgeInk } from '@/domain/color';
import { pointOf } from '@/domain/geo';
import { channelName, activeChannels } from '@/domain/channels';
import { SERVICE_MODES, serviceMode } from '@/domain/service-mode';
import { useThemeHex } from '@/hooks/use-theme-color';
import { cn } from '@/lib/utils';
import OutletEditor from './OutletEditor';
import PickedOutlet from './PickedOutlet';

const MapView = lazy(() => import('@/components/map/MapView'));

function BrandDialog({
  brand,
  onClose,
}: {
  brand: Brand | null;
  onClose: () => void;
}) {
  const themeHex = useThemeHex();
  const [name, setName] = useState(brand?.name ?? '');
  const [color, setColor] = useState(brand?.color ?? themeHex);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) {
      toast.error('Nama merek wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const data = { name: name.trim(), color, isActive: true };
      if (brand?.id) await dbUpdate('brands', brand.id, data);
      else
        await dbInsert('brands', {
          ...data,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        });
      toast.success('Merek disimpan.');
      onClose();
    } catch {
      toast.error('Gagal menyimpan merek. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{brand ? 'Ubah merek' : 'Merek baru'}</DialogTitle>
          <DialogDescription>
            Satu merek bisa punya banyak outlet dengan menu berbeda.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="brand-name">Nama merek</Label>
            <Input
              id="brand-name"
              className="h-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Kedai Kopi"
            />
          </div>
          <ColorPicker
            label="Warna merek"
            compact
            value={color}
            onChange={setColor}
          />
        </div>
        <DialogFooter>
          <Button className="h-11" onClick={save} disabled={saving}>
            Simpan
          </Button>
        </DialogFooter>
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
  const [picked, setPicked] = useState<string | null>(null);
  const pickedOutlet = outlets.find((item) => String(item.id) === picked);
  const pins = outlets.flatMap((o) => {
    const point = pointOf(o);
    return point
      ? [
          {
            id: String(o.id),
            name: o.name,
            point,
            color: brands.find((b) => String(b.id) === String(o.brandId))
              ?.color,
          },
        ]
      : [];
  });
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [brandDialog, setBrandDialog] = useState<{
    brand: Brand | null;
  } | null>(null);
  const [editor, setEditor] = useState<{
    outlet: Outlet | null;
    brandId?: string;
  } | null>(null);
  const loadAccounts = () =>
    listAccounts()
      .then(setAccounts)
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    void loadAccounts();
  }, []);

  const groups = useMemo(() => {
    const known = new Set(brands.map((b) => String(b.id)));
    const list = brands.map((brand) => ({
      brand,
      items: outlets.filter((o) => String(o.brandId) === String(brand.id)),
    }));
    const orphans = outlets.filter(
      (o) => !o.brandId || !known.has(String(o.brandId)),
    );
    return orphans.length ? [...list, { brand: null, items: orphans }] : list;
  }, [brands, outlets]);

  const openEditor = (outlet: Outlet | null, brandId?: string) => {
    if (!brands.length) {
      toast.error('Buat merek terlebih dahulu.');
      setBrandDialog({ brand: null });
      return;
    }
    // Tanpa daftar akun, akun yang sudah ada akan terlihat seolah belum dibuat.
    if (!accounts) {
      toast.error('Daftar akun belum termuat. Periksa koneksi lalu coba lagi.');
      void loadAccounts();
      return;
    }
    setEditor({ outlet, brandId });
  };

  const active = outlets.filter((outlet) => outlet.isActive !== false).length;
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-full text-sm text-muted-foreground sm:min-w-0 sm:flex-1">
          {brands.length} merek, {outlets.length} outlet
          {active < outlets.length && `, ${outlets.length - active} nonaktif`}
        </p>
        {pins.length > 0 && (
          <Segmented
            label="Tampilan outlet"
            fill
            className="max-sm:w-full sm:w-fit"
            value={showMap ? 'peta' : 'daftar'}
            options={[
              { value: 'daftar', label: 'Daftar', icon: <List /> },
              { value: 'peta', label: 'Peta', icon: <MapIcon /> },
            ]}
            onChange={(value) => setShowMap(value === 'peta')}
          />
        )}
        {editable && (
          <div className="flex gap-2 max-sm:w-full max-sm:[&>button]:flex-1 sm:ml-auto">
            <Button
              variant="outline"
              className="h-12"
              onClick={() => setBrandDialog({ brand: null })}
            >
              <Plus />
              Merek
            </Button>
            <Button className="h-12" onClick={() => openEditor(null)}>
              <Plus />
              Outlet
            </Button>
          </div>
        )}
      </div>

      {showMap && (
        <Suspense
          fallback={
            <div className="h-[60dvh] animate-pulse rounded-2xl bg-muted" />
          }
        >
          <MapView className="h-[60dvh]" pins={pins} onOpen={setPicked} />
          {pickedOutlet && (
            <PickedOutlet
              outlet={pickedOutlet}
              onEdit={editable ? () => openEditor(pickedOutlet) : undefined}
              onClose={() => setPicked(null)}
            />
          )}
        </Suspense>
      )}
      {loading && (
        <div
          role="status"
          aria-label="Memuat outlet"
          className="h-48 animate-pulse rounded-2xl bg-muted"
        />
      )}
      {!loading && groups.length === 0 && (
        <EmptyState
          icon={Store}
          title="Belum ada merek dan outlet"
          note="Mulai dari merek, lalu tambahkan outletnya."
          action={
            editable && (
              <Button
                className="h-12"
                onClick={() => setBrandDialog({ brand: null })}
              >
                <Plus />
                Buat merek
              </Button>
            )
          }
        />
      )}
      {groups.map(({ brand, items }) => (
        <section
          key={brand?.id ?? 'none'}
          aria-label={brand?.name ?? 'Belum punya merek'}
        >
          <header className="mb-2 flex items-center gap-3 px-1">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl text-base font-bold"
              style={{
                background: brand?.color ?? '#64748b',
                color: badgeInk(brand?.color ?? '#64748b'),
              }}
            >
              {brand?.name[0]?.toUpperCase() ?? '?'}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold leading-tight">
                {brand?.name ?? 'Belum punya merek'}
              </h2>
              <p className="truncate text-sm text-muted-foreground">
                {brand
                  ? `${items.length} outlet`
                  : 'Buka tiap outlet untuk memilih mereknya'}
              </p>
            </div>
            {editable && brand && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Ubah merek ${brand.name}`}
                  onClick={() => setBrandDialog({ brand })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-primary hover:text-primary"
                  aria-label={`Tambah outlet ${brand.name}`}
                  onClick={() => openEditor(null, String(brand.id))}
                >
                  <Plus />
                </Button>
              </>
            )}
          </header>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {items.map((outlet) => (
              <OutletCard
                key={outlet.id}
                outlet={outlet}
                accounts={accounts}
                onEdit={editable ? () => openEditor(outlet) : undefined}
              />
            ))}
            {items.length === 0 && (
              <li className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground md:col-span-2 2xl:col-span-3">
                Belum ada outlet di merek ini.
              </li>
            )}
          </ul>
        </section>
      ))}

      {brandDialog && (
        <BrandDialog
          brand={brandDialog.brand}
          onClose={() => setBrandDialog(null)}
        />
      )}
      {editor && (
        <OutletEditor
          outlet={editor.outlet}
          defaultBrandId={editor.brandId}
          brands={brands}
          outlets={outlets}
          accounts={accounts ?? []}
          onClose={() => setEditor(null)}
          onSaved={loadAccounts}
        />
      )}
    </div>
  );
}

function OutletCard({
  outlet,
  accounts,
  onEdit,
}: {
  outlet: Outlet;
  accounts: Account[] | null;
  onEdit?: () => void;
}) {
  const point = pointOf(outlet);
  const users =
    accounts?.filter((account) =>
      account.outletIds.includes(String(outlet.id)),
    ) ?? [];
  const mode = SERVICE_MODES.find(
    (item) => item.id === serviceMode(outlet),
  )!.name;
  const on = outlet.isActive !== false;
  return (
    <li className="min-w-0">
      <Card
        className={cn(
          'flex h-full flex-col overflow-hidden',
          !on && 'opacity-75',
        )}
      >
        <div className="flex items-start gap-3 p-4 pb-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold leading-snug">{outlet.name}</p>
            <p className="font-mono text-[13px] text-muted-foreground">
              {outlet.code || 'Tanpa kode'}
            </p>
          </div>
          <StatusPill tone={on ? 'hijau' : 'netral'}>
            {on ? 'Aktif' : 'Nonaktif'}
          </StatusPill>
        </div>
        <dl className="space-y-2 px-4 text-sm text-muted-foreground">
          <div className="flex gap-2.5">
            <dt>
              <MapPin className="mt-0.5 size-4" />
              <span className="sr-only">Alamat</span>
            </dt>
            <dd className="line-clamp-2 min-w-0 flex-1">
              {outlet.address || 'Alamat belum diisi'}
            </dd>
          </div>
          <div className="flex gap-2.5">
            <dt>
              <UserRound className="mt-0.5 size-4" />
              <span className="sr-only">Akun</span>
            </dt>
            <dd className="min-w-0 flex-1 truncate">
              {accounts
                ? users.map((user) => user.username).join(', ') ||
                  'Belum ada akun'
                : 'Memuat akun...'}
            </dd>
          </div>
        </dl>
        <p className="flex flex-wrap gap-1.5 px-4 pb-4 pt-3">
          <StatusPill>{mode}</StatusPill>
          {outlet.kitchenEnabled && (
            <StatusPill tone="kuning">Dapur</StatusPill>
          )}
          {outlet.selfOrderEnabled && (
            <StatusPill tone="tema">Self order</StatusPill>
          )}
          {activeChannels(outlet.channels).map((channel) => (
            <StatusPill key={channel} tone="hijau">
              {channelName(channel)}
            </StatusPill>
          ))}
        </p>
        {(onEdit || point) && (
          <div className="mt-auto flex border-t">
            {onEdit && (
              <button
                type="button"
                aria-label={`Atur ${outlet.name}`}
                className="flex h-12 flex-1 items-center justify-center gap-2 text-sm font-semibold text-primary hover:bg-primary/5"
                onClick={onEdit}
              >
                <Settings2 className="size-4" />
                Atur outlet
              </button>
            )}
            {point && (
              <Link
                to={`/admin/outlets/${outlet.id}/rute`}
                className={cn(
                  'flex h-12 flex-1 items-center justify-center gap-2 text-sm font-semibold text-foreground hover:bg-accent',
                  onEdit && 'border-l',
                )}
              >
                <Navigation className="size-4" />
                Rute
              </Link>
            )}
          </div>
        )}
      </Card>
    </li>
  );
}
