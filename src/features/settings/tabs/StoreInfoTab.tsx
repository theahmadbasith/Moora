import { useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Palette,
  Percent,
  Store,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, SwitchRow } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import InstagramIcon from '@/components/ui/InstagramIcon';
import { instagramName } from '@/domain/social';
import { Input } from '@/components/ui/input';
import { SelectBox } from '@/components/ui/select-box';
import { SectionCard } from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import PhotoCropModal from '@/components/photo/PhotoCropModal';
import { useOutletFeatures } from '@/data/features';
import {
  dbInsert,
  dbUpdate,
  dbUploadFile,
  useDbQuery,
  type StoreSettings,
} from '@/hooks/db-hooks';
import { TAX_NAMES } from '@/domain/tax-report';
import { THEME_COLORS, triple } from '@/domain/theme';
import { setThemeColor } from '@/hooks/use-store-theme';
import { compressImage } from '@/lib/image-utils';
import { cn } from '@/lib/utils';
import TablesCard from './TablesCard';

export default function StoreInfoTab({
  hasEditAccess: edit,
}: {
  hasEditAccess: boolean;
}) {
  const settings = useDbQuery<StoreSettings>('storeSettings')[0];
  return (
    <fieldset
      disabled={!edit}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2"
    >
      <StoreForm key={String(settings?.id ?? 'baru')} settings={settings} />
      <div className="min-w-0 space-y-4">
        <ThemeColors current={settings?.themeColor ?? THEME_COLORS[0].hue} />
        <TablesCard settings={settings} />
      </div>
    </fieldset>
  );
}

function ThemeColors({ current }: { current: string }) {
  const choose = (hue: string) => {
    setThemeColor(hue).catch((error: Error) => toast.error(error.message));
  };
  return (
    <SectionCard title="Warna aplikasi" icon={Palette}>
      <div
        role="radiogroup"
        aria-label="Warna aplikasi"
        className="grid grid-cols-4 gap-2"
      >
        {THEME_COLORS.map((color) => {
          const active = current === color.hue;
          return (
            <button
              key={color.hue}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(color.hue)}
              className={cn(
                'flex min-w-0 flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-xs font-medium transition-colors',
                active
                  ? 'border-primary bg-primary/5 ring-1 ring-primary'
                  : 'hover:border-primary/40',
              )}
            >
              <span
                className="grid size-9 place-items-center rounded-full text-white"
                style={{ background: `hsl(${triple(color.light)})` }}
              >
                {active && <Check className="size-5" strokeWidth={3} />}
              </span>
              <span className="max-w-full truncate">{color.name}</span>
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
}

function StoreForm({ settings }: { settings?: StoreSettings }) {
  const [f, setF] = useState(() => ({
    storeName: settings?.storeName ?? '',
    phone: settings?.phone ?? '',
    instagram: settings?.instagram ?? '',
    address: settings?.address ?? '',
    logo: settings?.logo ?? '',
    enableTax: !!settings?.enableTax,
    tax: String(settings?.taxPercentage || ''),
    taxName: settings?.taxName || 'PPN',
  }));
  const { selfOrder } = useOutletFeatures();
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  const [crop, setCrop] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const taxPercentage = Number(f.tax.replace(',', '.')) || 0;
    if (f.enableTax && !(taxPercentage > 0 && taxPercentage <= 100))
      return void toast.error('Isi pajak antara 0 dan 100 persen.');
    const instagram = instagramName(f.instagram);
    if (f.instagram.trim() && !instagram)
      return void toast.error('Nama akun Instagram tidak benar.', {
        description: 'Contoh: moora.coffee',
      });
    setBusy(true);
    try {
      const logo = f.logo.startsWith('data:')
        ? await dbUploadFile(
            'storeSettings',
            await compressImage(await (await fetch(f.logo)).blob(), 0.3),
          )
        : f.logo;
      const data = {
        storeName: f.storeName.trim(),
        phone: f.phone.trim(),
        instagram: instagram || null,
        address: f.address.trim(),
        logo: logo || null,
        enableTax: f.enableTax,
        taxPercentage,
        taxName: f.taxName,
      };
      await (settings?.id
        ? dbUpdate('storeSettings', settings.id, data)
        : dbInsert('storeSettings', {
            ...data,
            receiptFooter: 'Terima kasih atas kunjungan Anda',
            onboardingDone: true,
          }));
      set({ logo, instagram });
      toast.success('Info toko disimpan.');
    } catch (err) {
      toast.error(
        (err as Error).message || 'Info toko gagal disimpan.',
        f.logo.startsWith('data:')
          ? { description: 'Mengunggah logo memerlukan internet.' }
          : undefined,
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="min-w-0 space-y-4">
      <SectionCard
        title="Identitas toko"
        icon={Store}
        bodyClassName="space-y-4"
      >
        <div className="flex items-center gap-4">
          {f.logo ? (
            <img
              src={f.logo}
              alt="Logo toko"
              className="size-20 shrink-0 rounded-2xl border bg-white object-contain p-1"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-20 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground"
            >
              <Store className="size-8" />
            </span>
          )}
          <div className="flex min-w-0 flex-wrap gap-2">
            <FileButton
              label={f.logo ? 'Ganti logo' : 'Pilih logo'}
              icon={<Camera />}
              onPick={setCrop}
            />
            {f.logo && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-12 text-destructive hover:text-destructive"
                aria-label="Hapus logo"
                onClick={() => set({ logo: '' })}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
        <Field label="Nama toko" htmlFor="toko-nama">
          <Input
            id="toko-nama"
            required
            maxLength={60}
            className="h-12"
            value={f.storeName}
            onChange={(event) => set({ storeName: event.target.value })}
          />
        </Field>
        <Field label="Telepon atau WhatsApp" htmlFor="toko-telepon">
          <Input
            id="toko-telepon"
            type="tel"
            maxLength={20}
            className="h-12"
            value={f.phone}
            onChange={(event) => set({ phone: event.target.value })}
          />
        </Field>
        <Field
          label="Instagram"
          note={selfOrder ? 'Muncul di halaman self order.' : undefined}
          htmlFor="toko-instagram"
        >
          <div className="relative">
            <InstagramIcon
              brand
              className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2"
            />
            <Input
              id="toko-instagram"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={80}
              placeholder="moora.coffee"
              className="h-12 pl-11"
              value={f.instagram}
              onChange={(event) => set({ instagram: event.target.value })}
            />
          </div>
        </Field>
        <Field label="Alamat" htmlFor="toko-alamat">
          <Textarea
            id="toko-alamat"
            rows={3}
            value={f.address}
            onChange={(event) => set({ address: event.target.value })}
          />
        </Field>
      </SectionCard>
      <SectionCard title="Pajak" icon={Percent} bodyClassName="space-y-4">
        <SwitchRow
          label="Pajak"
          note={`Ditambahkan ke total setiap pesanan${selfOrder ? ', termasuk self order' : ''}.`}
          checked={f.enableTax}
          onChange={(enableTax) => set({ enableTax })}
        />
        {f.enableTax && (
          <Field label="Nama pajak di struk dan laporan" htmlFor="nama-pajak">
            <SelectBox
              id="nama-pajak"
              label="Nama pajak"
              value={f.taxName}
              onChange={(taxName) => set({ taxName })}
              options={[...TAX_NAMES]}
              className="sm:max-w-60"
            />
            <p className="mt-1.5 text-sm text-muted-foreground">
              Kafe dan restoran umumnya memungut PBJT, dulu PB1, untuk
              pemerintah daerah.
            </p>
          </Field>
        )}
        {f.enableTax && (
          <Field label="Besar pajak (%)" htmlFor="toko-pajak">
            <Input
              id="toko-pajak"
              inputMode="decimal"
              className="h-12 max-w-32"
              value={f.tax}
              onChange={(event) =>
                set({ tax: event.target.value.replace(/[^\d.,]/g, '') })
              }
            />
          </Field>
        )}
      </SectionCard>
      <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}Simpan
      </Button>
      <PhotoCropModal
        open={!!crop}
        file={crop}
        disableCompression
        onOpenChange={(on) => !on && setCrop(null)}
        onCropped={(logo) => {
          set({ logo });
          setCrop(null);
        }}
      />
    </form>
  );
}
