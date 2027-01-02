import { useMemo, useState } from 'react';
import { Bike, Loader2, PackageSearch, Percent, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { Card, EmptyState, StatGrid, StatCard } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import { useOutletMenu } from '@/data/outlet-menu';
import { useOutletScope } from '@/data/scope';
import {
  activeChannels,
  CHANNELS,
  channelEarning,
  channelSetting,
  menuPrice,
  presetPrice,
  soldIn,
  tidyItems,
  type ChannelId,
  type ChannelItem,
  type ChannelSetting,
  type Preset,
} from '@/domain/channels';
import {
  dbUpdate,
  useDbQuery,
  type Category,
  type Outlet,
  type Product,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { digits } from '@/lib/money';
import PresetDialog from './PresetDialog';
import PriceRow from './PriceRow';

const APPS = (Object.keys(CHANNELS) as ChannelId[]).map((value) => ({
  value,
  label: CHANNELS[value].name,
}));
const STEP = 40;
type Draft = ChannelSetting & { items: Map<string, ChannelItem> };

const draftOf = (outlet: Outlet, id: ChannelId): Draft => ({
  ...channelSetting(outlet.channels, id),
  items: new Map(
    (outlet.channels?.[id]?.items ?? []).map((item) => [String(item.id), item]),
  ),
});

/** Harga tiap menu di GoFood, GrabFood, dan ShopeeFood, terpisah untuk setiap outlet. */
export default function OnlinePrices() {
  const { isAdmin, isOwner } = usePermissions();
  const edit = isAdmin || isOwner;
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets').filter(
    (outlet) => outlet.isActive !== false,
  );
  const categories = useDbQuery<Category>('categories');
  const [chosen, setChosen] = useState('');
  const outlet =
    outlets.find((row) => String(row.id) === (scope ?? chosen)) ??
    outlets.find((row) => activeChannels(row.channels).length > 0) ??
    outlets[0];
  const outletId = String(outlet?.id ?? '');
  const [app, setApp] = useState<ChannelId>('gofood');
  const { menu, loading } = useOutletMenu(outlet);
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [preset, setPreset] = useState(false);
  const [busy, setBusy] = useState(false);
  // Perubahan tiap aplikasi dan outlet disimpan terpisah, jadi berpindah tab tidak menghilangkannya.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  const key = `${outletId}|${app}`;
  const draft = useMemo(
    () => drafts[key] ?? (outlet ? draftOf(outlet, app) : null),
    [drafts, key, outlet, app],
  );
  const shown = useMemo(() => {
    const words = text.trim().toLowerCase();
    return menu
      .filter(
        (product) =>
          (!category || String(product.categoryId) === category) &&
          (!words ||
            `${product.name} ${product.sku ?? ''}`
              .toLowerCase()
              .includes(words)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [menu, text, category]);

  if (!outlet || !draft)
    return (
      <EmptyState
        icon={Store}
        title="Belum ada outlet"
        note="Tambahkan outlet dulu di Merek & Outlet."
      />
    );

  const patch = (change: Partial<Draft>) =>
    setDrafts((all) => ({
      ...all,
      [key]: { ...(all[key] ?? draft), ...change },
    }));
  const setItem = (id: string, change: Partial<ChannelItem>) => {
    const items = new Map(draft.items);
    items.set(id, { ...items.get(id), ...change, id });
    patch({ items });
  };
  const applyPreset = (rule: Preset | null) => {
    const items = new Map(draft.items);
    for (const product of shown) {
      const id = String(product.id);
      const extras = rule
        ? (product.variants ?? []).flatMap((group) =>
            group.options
              .filter((option) => option.price > 0)
              .map((option) => ({
                group: group.name,
                option: option.name,
                price:
                  // Kenaikan rupiah berlaku untuk menunya, bukan untuk setiap tambahan.
                  rule.type === 'percentage'
                    ? presetPrice(option.price, rule)
                    : option.price,
              })),
          )
        : [];
      items.set(id, {
        id,
        off: items.get(id)?.off,
        price: rule ? presetPrice(product.price, rule) : null,
        extras,
      });
    }
    patch({ items });
    toast.success(
      rule
        ? `Harga ${shown.length} menu dihitung. Periksa, lalu simpan.`
        : `${shown.length} menu kembali mengikuti kenaikan otomatis.`,
    );
  };
  const copyFrom = (source: ChannelId) => {
    patch({
      items: new Map(
        (drafts[`${outletId}|${source}`] ?? draftOf(outlet, source)).items,
      ),
    });
    toast.success(`Harga disalin dari ${CHANNELS[source].name}.`);
  };

  const changed = Object.keys(drafts);
  const save = async () => {
    setBusy(true);
    try {
      for (const id of changed) {
        const [target, channel] = id.split('|') as [string, ChannelId];
        const { items, ...setting } = drafts[id];
        await dbUpdate('outlets', target, {
          [`channels.${channel}`]: {
            ...setting,
            items: tidyItems(items.values()),
          },
        });
      }
      setDrafts({});
      toast.success('Harga ojek online tersimpan.');
    } catch (e) {
      toast.error((e as Error).message || 'Gagal menyimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const list = { markup: draft.markup, items: draft.items };
  const sold = menu.filter((product) => soldIn(product.id, list));
  const special = sold.filter(
    (product) => draft.items.get(String(product.id))?.price,
  ).length;
  const losing = sold.filter(
    (product) =>
      channelEarning(
        menuPrice(product, list),
        draft.commission,
        Number(product.hpp),
      ).profit < 0,
  ).length;
  const sources = APPS.filter(
    (row) =>
      row.value !== app &&
      (drafts[`${outletId}|${row.value}`]?.items.size ||
        outlet.channels?.[row.value]?.items?.length),
  );

  return (
    <div className="space-y-4 pb-28">
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Segmented
          as="tab"
          label="Aplikasi"
          value={app}
          options={APPS}
          onChange={setApp}
          fill
          className="sm:w-fit"
        />
        {!scope && outlets.length > 1 && (
          <SelectBox
            label="Outlet"
            value={outletId}
            onChange={setChosen}
            options={optionsOf(outlets)}
            className="sm:w-56"
          />
        )}
      </div>

      <Card className="p-4 sm:p-5">
        <label className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <Bike className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block font-semibold">Jual di {CHANNELS[app].name}</b>
            <span className="text-sm text-muted-foreground">
              {draft.enabled
                ? 'Muncul sebagai pilihan Ojek online di kasir.'
                : 'Nyalakan supaya bisa dipilih di kasir.'}
            </span>
          </span>
          <Switch
            aria-label={`Jual di ${CHANNELS[app].name}`}
            checked={draft.enabled}
            disabled={!edit}
            onCheckedChange={(enabled) => patch({ enabled })}
          />
        </label>
        {draft.enabled && (
          <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 sm:max-w-md">
            {(
              [
                ['markup', 'Kenaikan otomatis', 300],
                ['commission', 'Komisi aplikasi', 100],
              ] as const
            ).map(([field, label, max]) => (
              <label key={field} className="space-y-1.5 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="relative block">
                  <Input
                    aria-label={label}
                    inputMode="numeric"
                    className="h-12 pr-9 text-base"
                    disabled={!edit}
                    value={draft[field] || ''}
                    placeholder="0"
                    onChange={(event) =>
                      patch({
                        [field]: Math.min(max, digits(event.target.value)),
                      })
                    }
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                    %
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </Card>

      {draft.enabled && (
        <>
          <StatGrid>
            <StatCard
              label="Menu dijual"
              value={`${sold.length} dari ${menu.length}`}
              icon={Store}
            />
            <StatCard label="Harga khusus" value={special} icon={Percent} />
            <StatCard
              label="Rugi setelah komisi"
              value={losing}
              icon={Bike}
              tone={losing ? 'merah' : 'hijau'}
            />
          </StatGrid>
          <div className="grid gap-2 md:flex">
            <SearchField
              label="Cari menu"
              placeholder="Cari menu"
              className="md:flex-1"
              value={text}
              onChange={(value) => {
                setText(value);
                setLimit(STEP);
              }}
            />
            <SelectBox
              label="Kategori"
              value={category}
              onChange={(value) => {
                setCategory(value);
                setLimit(STEP);
              }}
              options={optionsOf(categories, 'Semua kategori')}
              className="md:w-52"
            />
            {edit && sources.length > 0 && (
              <SelectBox
                label="Salin harga dari"
                placeholder="Salin harga dari"
                value=""
                onChange={(id) => copyFrom(id as ChannelId)}
                options={sources}
                className="md:w-48"
              />
            )}
            {edit && (
              <Button
                variant="outline"
                className="h-12"
                disabled={!shown.length}
                onClick={() => setPreset(true)}
              >
                <Percent />
                Atur sekaligus
              </Button>
            )}
          </div>
          {shown.length ? (
            <Card className="overflow-hidden">
              <ul className="divide-y">
                {shown.slice(0, limit).map((product: Product) => (
                  <PriceRow
                    key={`${key}|${product.id}`}
                    product={product}
                    category={categories.find(
                      (row) => String(row.id) === String(product.categoryId),
                    )}
                    item={draft.items.get(String(product.id))}
                    prices={list}
                    commission={draft.commission}
                    disabled={!edit}
                    onChange={(change) => setItem(String(product.id), change)}
                  />
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState
              icon={PackageSearch}
              title={
                loading
                  ? 'Memuat menu'
                  : menu.length
                    ? 'Menu tidak ditemukan'
                    : 'Outlet ini belum punya menu'
              }
              note={
                menu.length || loading
                  ? undefined
                  : 'Pilih menunya dulu di Merek & Outlet.'
              }
            />
          )}
          {shown.length > limit && (
            <Button
              variant="outline"
              className="h-12 w-full"
              onClick={() => setLimit(limit + STEP)}
            >
              Tampilkan lagi ({shown.length - limit})
            </Button>
          )}
        </>
      )}

      {changed.length > 0 && (
        <div className="sticky bottom-3 z-20 flex items-center gap-2 rounded-2xl border bg-card p-2.5 pl-4 shadow-modal">
          <span className="min-w-0 flex-1 text-sm font-medium">
            Belum disimpan
          </span>
          <Button
            variant="ghost"
            className="h-12"
            disabled={busy}
            onClick={() => setDrafts({})}
          >
            Batalkan
          </Button>
          <Button
            className="h-12 px-6"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy && <Loader2 className="animate-spin" />}
            Simpan
          </Button>
        </div>
      )}
      {preset && (
        <PresetDialog
          app={CHANNELS[app].name}
          count={shown.length}
          example={shown[0]}
          onApply={applyPreset}
          onClose={() => setPreset(false)}
        />
      )}
    </div>
  );
}
