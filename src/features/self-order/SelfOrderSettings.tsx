import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { dbUpdate, useDbQuery, type Outlet, type StoreSettings } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { OutletPicker, SelfOrderOff } from './OutletBar';
import { useSelfOrderOutlet } from './use-self-order-outlet';

const themes = [
  {
    id: 'standar',
    name: 'Standar',
    desc: 'Desain minimalis, modern, bersih, dan fungsional.',
    preview: (
      <div className="w-full h-full bg-background rounded-md border border-border p-2 flex flex-col justify-between">
        <div className="flex gap-1 items-center">
          <div className="w-2.5 h-2.5 rounded-full bg-primary/70" />
          <div className="w-8 h-1.5 bg-muted rounded" />
        </div>
        <div className="space-y-1">
          <div className="w-full h-1 bg-muted rounded" />
          <div className="w-3/4 h-1 bg-muted rounded" />
        </div>
        <div className="w-full h-3.5 bg-primary rounded flex items-center justify-center">
          <div className="w-5 h-0.5 bg-primary-foreground/80 rounded" />
        </div>
      </div>
    )
  },
  {
    id: 'neobrutalism',
    name: 'Neobrutalism',
    desc: 'Tampilan retro-modern dengan garis tebal, kontras tinggi, dan bayangan tegas.',
    preview: (
      <div className="w-full h-full bg-[#FFFBEB] rounded-md border-2 border-black p-2 flex flex-col justify-between shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
        <div className="flex gap-1 items-center">
          <div className="w-2.5 h-2.5 rounded-full bg-[#3B82F6] border border-black" />
          <div className="w-8 h-1.5 bg-black rounded-none" />
        </div>
        <div className="space-y-1">
          <div className="w-full h-1 bg-black rounded-none" />
          <div className="w-3/4 h-1 bg-black rounded-none" />
        </div>
        <div className="w-full h-3.5 bg-[#F59E0B] border border-black rounded-none flex items-center justify-center shadow-[1px_1px_0px_0px_rgba(0,0,0,1)]">
          <div className="w-5 h-0.5 bg-black rounded-none" />
        </div>
      </div>
    )
  },
  {
    id: 'glashmorphism',
    name: 'Glassmorphism',
    desc: 'Efek kaca transparan dengan latar belakang blur dan gradien lembut.',
    preview: (
      <div className="w-full h-full bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 rounded-md p-2 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.1),transparent)]" />
        <div className="flex gap-1 items-center z-10">
          <div className="w-2.5 h-2.5 rounded-full bg-white/40 border border-white/20 backdrop-blur-[1px]" />
          <div className="w-8 h-1.5 bg-white/30 rounded backdrop-blur-[1px]" />
        </div>
        <div className="space-y-1 z-10">
          <div className="w-full h-1 bg-white/30 rounded backdrop-blur-[1px]" />
          <div className="w-3/4 h-1 bg-white/30 rounded backdrop-blur-[1px]" />
        </div>
        <div className="w-full h-3.5 bg-white/25 border border-white/35 rounded flex items-center justify-center backdrop-blur-sm z-10">
          <div className="w-5 h-0.5 bg-white/80 rounded" />
        </div>
      </div>
    )
  },
  {
    id: 'claymorphism',
    name: 'Claymorphism',
    desc: 'Tampilan 3D organik yang lembut dan warna tenang.',
    preview: (
      <div className="w-full h-full bg-slate-100 rounded-md p-2 flex flex-col justify-between">
        <div className="flex gap-1 items-center">
          <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-[inset_-1px_-1px_2px_rgba(0,0,0,0.2),_inset_1px_1px_2px_rgba(255,255,255,0.6)]" />
          <div className="w-8 h-1.5 bg-indigo-200 rounded-lg shadow-[inset_1px_1px_2px_rgba(0,0,0,0.05)]" />
        </div>
        <div className="space-y-1">
          <div className="w-full h-1 bg-indigo-200 rounded-lg shadow-[inset_1px_1px_2px_rgba(0,0,0,0.05)]" />
          <div className="w-3/4 h-1 bg-indigo-200 rounded-lg shadow-[inset_1px_1px_2px_rgba(0,0,0,0.05)]" />
        </div>
        <div className="w-full h-3.5 bg-indigo-500 rounded-lg flex items-center justify-center shadow-[inset_-1.5px_-1.5px_3px_rgba(0,0,0,0.3),_inset_1.5px_1.5px_3px_rgba(255,255,255,0.4),_0_2px_4px_rgba(99,102,241,0.2)]">
          <div className="w-5 h-0.5 bg-white/80 rounded-lg" />
        </div>
      </div>
    )
  }
];

const MODES = [
  { id: 'diantar', label: 'Diantar ke meja', icon: UtensilsCrossed },
  { id: 'ambil', label: 'Diambil sendiri', icon: Package },
] as const;

const ASK_WHATSAPP = [['tidak', 'Tidak diminta'], ['opsional', 'Boleh diisi'], ['wajib', 'Wajib diisi']] as const;

const TOGGLES = [
  { key: 'selfOrderOpen', label: 'Terima pesanan', note: 'Matikan saat tutup atau terlalu ramai. Menu tetap bisa dilihat.', on: (o: Outlet) => o.selfOrderOpen !== false },
  { key: 'splitBillEnabled', label: 'Split bill', note: 'Satu tagihan bisa dibagi ke beberapa orang.', on: (o: Outlet) => o.splitBillEnabled !== false },
] as const;

export default function SelfOrderSettings() {
  const state = useSelfOrderOutlet();
  const { outlet, canManage } = state;
  const { isAdmin } = usePermissions();
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { setAddress(store?.customerUrl ?? ''); }, [store?.customerUrl]);

  if (!outlet) return <SelfOrderOff hasOutlets={state.hasOutlets} />;

  const save = async (patch: Partial<Outlet>, message: string) => {
    setSaving(true);
    try { await dbUpdate('outlets', outlet.id!, patch); toast.success(message); } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };
  const saveAddress = async () => {
    const value = address.trim();
    const full = value && !/^https?:\/\//i.test(value) ? `https://${value}` : value;
    try { if (full) new URL(full); } catch { toast.error('Alamat web tidak valid.'); return; }
    if (!store?.id) { toast.error('Isi Informasi Toko dulu di Pengaturan.'); return; }
    setSaving(true);
    try { await dbUpdate('storeSettings', store.id, { customerUrl: full }); toast.success('Alamat self order disimpan. Cetak ulang QR meja bila alamatnya berubah.'); } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };
  const off = !canManage || saving;
  const mode = outlet.deliveryMode ?? 'diantar';
  const theme = outlet.selfOrderTheme ?? 'standar';

  return (
    <div className="space-y-4 pb-24">
      <OutletPicker state={state} />
      {!canManage && <p className="rounded-xl bg-muted/60 p-3.5 text-sm text-muted-foreground">Akun ini hanya bisa melihat pengaturan self order.</p>}

      <section className="divide-y rounded-2xl border bg-card">
        {TOGGLES.map(({ key, label, note, on }) => (
          <label key={key} className="flex items-center gap-4 p-4">
            <span className="flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted-foreground">{note}</span></span>
            <Switch checked={on(outlet)} disabled={off} onCheckedChange={value => void save({ [key]: value }, `${label} ${value ? 'dinyalakan' : 'dimatikan'}.`)} />
          </label>
        ))}
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Penyerahan pesanan</h2>
        <div className="grid grid-cols-2 gap-3">
          {MODES.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" disabled={off} aria-pressed={mode === id} onClick={() => void save({ deliveryMode: id }, 'Cara penyerahan disimpan.')}
              className={cn('flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border text-sm font-medium', mode === id ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}><Icon className="size-5" />{label}</button>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div><h2 className="text-sm font-semibold">Nomor WhatsApp pelanggan</h2><p className="text-xs text-muted-foreground">Ditanyakan sebelum memesan. Kasir bisa mengirim struk dan kabar pesanan ke nomor ini, dan riwayat belanjanya tercatat di Pelanggan.</p></div>
        <div role="group" aria-label="Nomor WhatsApp pelanggan" className="grid grid-cols-3 gap-2">{ASK_WHATSAPP.map(([id, label]) => <button key={id} type="button" disabled={off} aria-pressed={(outlet.askWhatsapp ?? 'tidak') === id} onClick={() => void save({ askWhatsapp: id }, 'Pilihan nomor WhatsApp disimpan.')}
          className={cn('min-h-12 rounded-xl border px-2 text-sm font-medium', (outlet.askWhatsapp ?? 'tidak') === id ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}>{label}</button>)}</div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Tema halaman pelanggan</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {themes.map(t => (
            <button key={t.id} type="button" disabled={off} aria-pressed={theme === t.id} onClick={() => void save({ selfOrderTheme: t.id }, `Tema ${t.name} dipakai.`)}
              className={cn('rounded-xl border p-3 text-left', theme === t.id ? 'border-primary ring-1 ring-primary' : 'hover:border-primary/40')}>
              <span className="block h-24">{t.preview}</span>
              <span className="mt-3 block text-sm font-semibold">{t.name}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t.desc}</span>
            </button>
          ))}
        </div>
      </section>

      {isAdmin && (
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          <div><h2 className="text-sm font-semibold">Alamat web self order</h2><p className="text-xs text-muted-foreground">Dipakai semua outlet sebagai alamat QR. Kosongkan untuk memakai alamat bawaan.</p></div>
          <div className="flex gap-2">
            <Input className="h-11" inputMode="url" aria-label="Alamat web self order" placeholder="https://self-moora.vercel.app" value={address} onChange={e => setAddress(e.target.value)} />
            <Button className="h-11" disabled={saving || address.trim() === (store?.customerUrl ?? '')} onClick={() => void saveAddress()}>Simpan</Button>
          </div>
          <Button asChild variant="link" className="h-auto p-0"><Link to="/admin/self-order/tables">Buka Meja & QR</Link></Button>
        </section>
      )}
    </div>
  );
}
