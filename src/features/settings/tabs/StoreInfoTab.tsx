import { useState } from 'react';
import { Camera, Check, Loader2, Store, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import PhotoCropModal from '@/features/inventory/components/PhotoCropModal';
import { dbInsert, dbUpdate, dbUploadFile, useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { THEME_COLORS, getThemeHSL, setThemeColor } from '@/hooks/use-theme-color';
import { compressImage } from '@/lib/image-utils';
import { cn } from '@/lib/utils';
import TablesCard from './TablesCard';

const CARD = 'rounded-2xl border bg-card p-4 sm:p-5';

export default function StoreInfoTab({ hasEditAccess: edit }: { hasEditAccess: boolean }) {
  const settings = useDbQuery<StoreSettings>('storeSettings')[0];
  const color = settings?.themeColor ?? THEME_COLORS[0].hue;
  return (
    <fieldset disabled={!edit} className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <StoreForm key={String(settings?.id ?? 'baru')} settings={settings} />
      <div className="min-w-0 space-y-4">
        <section className={CARD}><h3 className="font-semibold">Warna aplikasi</h3><div role="group" aria-label="Warna aplikasi" className="mt-3 grid grid-cols-4 gap-2">{THEME_COLORS.map(c => <button key={c.hue} type="button" aria-pressed={color === c.hue} onClick={() => { setThemeColor(c.hue).catch(e => toast.error((e as Error).message)); }} className={cn('flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs', color === c.hue && 'border-primary ring-1 ring-primary')}><span className="grid size-9 place-items-center rounded-full text-white" style={{ background: `hsl(${getThemeHSL(c.hue)})` }}>{color === c.hue && <Check className="size-5" />}</span>{c.name}</button>)}</div></section>
        <section className="overflow-hidden rounded-2xl border bg-card"><h3 className="px-4 pt-4 font-semibold">Meja</h3><TablesCard settings={settings} /></section>
      </div>
    </fieldset>
  );
}

function StoreForm({ settings }: { settings?: StoreSettings }) {
  const [f, setF] = useState(() => ({ storeName: settings?.storeName ?? '', phone: settings?.phone ?? '', address: settings?.address ?? '', logo: settings?.logo ?? '', enableTax: !!settings?.enableTax, tax: String(settings?.taxPercentage || '') }));
  const set = (part: Partial<typeof f>) => setF(was => ({ ...was, ...part }));
  const [crop, setCrop] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const taxPercentage = Number(f.tax.replace(',', '.')) || 0;
    if (f.enableTax && !(taxPercentage > 0 && taxPercentage <= 100)) return void toast.error('Isi pajak antara 0 dan 100 persen.');
    setBusy(true);
    try {
      const logo = f.logo.startsWith('data:') ? await dbUploadFile('storeSettings', await compressImage(await (await fetch(f.logo)).blob(), 0.3)) : f.logo;
      const data = { storeName: f.storeName.trim(), phone: f.phone.trim(), address: f.address.trim(), logo: logo || null, enableTax: f.enableTax, taxPercentage };
      await (settings?.id ? dbUpdate('storeSettings', settings.id, data) : dbInsert('storeSettings', { ...data, receiptFooter: 'Terima kasih atas kunjungan Anda', onboardingDone: true }));
      set({ logo });
      toast.success('Info toko disimpan.');
    } catch (err) { toast.error((err as Error).message || 'Info toko gagal disimpan.', f.logo.startsWith('data:') ? { description: 'Mengunggah logo memerlukan internet.' } : undefined); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className={cn(CARD, 'min-w-0 space-y-4 text-sm font-medium')}>
      <div className="flex items-center gap-4">{f.logo ? <img src={f.logo} alt="Logo toko" className="size-20 rounded-xl border bg-white object-contain" /> : <span className="grid size-20 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><Store className="size-8" /></span>}
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="h-11" asChild><label className="cursor-pointer"><Camera />{f.logo ? 'Ganti logo' : 'Pilih logo'}<input type="file" accept="image/*" aria-label="Logo toko" className="sr-only" onChange={e => { setCrop(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label></Button>{f.logo && <Button type="button" variant="outline" className="h-11 text-destructive" onClick={() => set({ logo: '' })}><Trash2 />Hapus</Button>}</div></div>
      <label className="block">Nama toko<Input required maxLength={60} className="mt-1.5 h-12 text-base" value={f.storeName} onChange={e => set({ storeName: e.target.value })} /></label>
      <label className="block">Telepon<Input type="tel" maxLength={20} className="mt-1.5 h-12 text-base" value={f.phone} onChange={e => set({ phone: e.target.value })} /></label>
      <label className="block">Alamat<Textarea rows={2} className="mt-1.5 text-base" value={f.address} onChange={e => set({ address: e.target.value })} /></label>
      <div className="rounded-xl border p-3.5"><label className="flex items-center gap-4"><span className="flex-1">Pajak<span className="block font-normal text-muted-foreground">Ditambahkan ke total setiap pesanan, termasuk self order.</span></span><Switch aria-label="Pajak" checked={f.enableTax} onCheckedChange={enableTax => set({ enableTax })} /></label>
        {f.enableTax && <label className="mt-3 block">Besar pajak (%)<Input inputMode="decimal" className="mt-1.5 h-12 max-w-32 text-base" value={f.tax} onChange={e => set({ tax: e.target.value.replace(/[^\d.,]/g, '') })} /></label>}</div>
      <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Simpan</Button>
      <PhotoCropModal open={!!crop} file={crop} disableCompression onOpenChange={on => !on && setCrop(null)} onCropped={logo => { set({ logo }); setCrop(null); }} />
    </form>
  );
}
