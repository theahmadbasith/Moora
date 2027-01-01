import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Globe,
  MessageCircle,
  Package,
  Palette,
  QrCode,
  Store,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SwitchRow } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ChoiceTiles } from '@/components/ui/segmented';
import { SectionCard, Toolbar } from '@/components/ui/surface';
import {
  dbUpdate,
  useDbQuery,
  type Outlet,
  type StoreSettings,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { OutletPicker, SelfOrderOff } from './OutletBar';
import ThemePreview from './ThemePreview';
import { useSelfOrderOutlet } from './use-self-order-outlet';

// `glashmorphism` adalah id yang sudah tersimpan di data outlet, jadi ejaannya dipertahankan.
const THEMES = [
  { id: 'standar', name: 'Standar', note: 'Bersih dan ringan.' },
  {
    id: 'neobrutalism',
    name: 'Neobrutalism',
    note: 'Garis tebal dan bayangan tegas.',
  },
  { id: 'glashmorphism', name: 'Glassmorphism', note: 'Kartu tembus pandang.' },
  {
    id: 'claymorphism',
    name: 'Claymorphism',
    note: 'Kartu lembut dan membulat.',
  },
];
const HANDOVER = [
  { value: 'diantar', label: 'Diantar ke meja', icon: <UtensilsCrossed /> },
  { value: 'ambil', label: 'Diambil sendiri', icon: <Package /> },
] as const;
const ASK_WHATSAPP = [
  { value: 'tidak', label: 'Tidak diminta' },
  { value: 'opsional', label: 'Boleh diisi' },
  { value: 'wajib', label: 'Wajib diisi' },
] as const;

export default function SelfOrderSettings() {
  const state = useSelfOrderOutlet();
  const { outlet, canManage } = state;
  const { isAdmin } = usePermissions();
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const [saving, setSaving] = useState(false);

  if (!outlet) return <SelfOrderOff hasOutlets={state.hasOutlets} />;

  const save = async (patch: Partial<Outlet>, message: string) => {
    if (!canManage || saving) return;
    setSaving(true);
    try {
      await dbUpdate('outlets', outlet.id!, patch);
      toast.success(message);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const theme = outlet.selfOrderTheme ?? 'standar';
  const open = outlet.selfOrderOpen !== false;
  const split = outlet.splitBillEnabled !== false;

  return (
    <div className="pb-10">
      <Toolbar>
        <div className="max-sm:col-span-2 sm:w-64">
          <OutletPicker state={state} />
        </div>
        <Button
          asChild
          variant="outline"
          className="h-12 max-sm:col-span-2 sm:ml-auto"
        >
          <Link to="/admin/self-order/tables">
            <QrCode />
            Meja & QR
          </Link>
        </Button>
      </Toolbar>
      {!canManage && (
        <p className="mb-4 rounded-xl bg-muted p-3.5 text-sm text-muted-foreground">
          Akun ini hanya bisa melihat pengaturan self order.
        </p>
      )}

      <fieldset
        disabled={!canManage}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2"
      >
        <SectionCard title="Pesanan" icon={Store} bodyClassName="space-y-2.5">
          <SwitchRow
            label="Terima pesanan"
            note="Matikan saat tutup atau terlalu ramai. Menu tetap bisa dilihat."
            icon={<Store />}
            checked={open}
            disabled={!canManage || saving}
            onChange={(value) =>
              void save(
                { selfOrderOpen: value },
                value
                  ? 'Self order menerima pesanan.'
                  : 'Self order berhenti menerima pesanan.',
              )
            }
          />
          <SwitchRow
            label="Split bill"
            note="Satu tagihan bisa dibagi ke beberapa orang."
            icon={<Users />}
            checked={split}
            disabled={!canManage || saving}
            onChange={(value) =>
              void save(
                { splitBillEnabled: value },
                value ? 'Split bill dinyalakan.' : 'Split bill dimatikan.',
              )
            }
          />
          <div className="pt-2">
            <h3 className="mb-2 text-sm font-medium">Penyerahan pesanan</h3>
            <ChoiceTiles
              label="Penyerahan pesanan"
              value={outlet.deliveryMode ?? 'diantar'}
              onChange={(value) =>
                void save({ deliveryMode: value }, 'Cara penyerahan disimpan.')
              }
              options={HANDOVER}
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Nomor WhatsApp pelanggan"
          icon={MessageCircle}
          bodyClassName="space-y-3"
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            Ditanyakan sebelum memesan. Kasir bisa mengirim struk dan kabar
            pesanan ke nomor ini, dan riwayat belanjanya tercatat di Pelanggan.
          </p>
          <ChoiceTiles
            label="Nomor WhatsApp pelanggan"
            columns={3}
            value={outlet.askWhatsapp ?? 'tidak'}
            onChange={(value) =>
              void save(
                { askWhatsapp: value },
                'Pilihan nomor WhatsApp disimpan.',
              )
            }
            options={ASK_WHATSAPP}
          />
        </SectionCard>

        <SectionCard
          title="Tema halaman pelanggan"
          icon={Palette}
          className="lg:col-span-2"
        >
          <div
            role="radiogroup"
            aria-label="Tema halaman pelanggan"
            className="grid grid-cols-2 gap-3 xl:grid-cols-4"
          >
            {THEMES.map(({ id, name, note }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() =>
                    void save({ selfOrderTheme: id }, `Tema ${name} dipakai.`)
                  }
                  className={cn(
                    'relative rounded-2xl border p-2 text-left transition-colors',
                    active
                      ? 'border-primary ring-1 ring-primary'
                      : 'hover:border-primary/40',
                  )}
                >
                  <ThemePreview theme={id} />
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute right-3.5 top-3.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  )}
                  <span className="block px-1.5 pt-2.5 text-sm font-semibold">
                    {name}
                  </span>
                  <span className="block px-1.5 pb-1 text-[13px] leading-snug text-muted-foreground">
                    {note}
                  </span>
                </button>
              );
            })}
          </div>
        </SectionCard>

        {isAdmin && <WebAddress key={store?.customerUrl ?? ''} store={store} />}
      </fieldset>
    </div>
  );
}

/** Alamat dasar semua QR. Berlaku untuk semua outlet, jadi hanya admin yang bisa mengubahnya. */
function WebAddress({ store }: { store?: StoreSettings }) {
  const saved = store?.customerUrl ?? '';
  const [address, setAddress] = useState(saved);
  const [saving, setSaving] = useState(false);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = address.trim();
    const full =
      value && !/^https?:\/\//i.test(value) ? `https://${value}` : value;
    if (full && !URL.canParse(full)) {
      toast.error('Alamat web tidak valid.');
      return;
    }
    if (!store?.id) {
      toast.error('Isi Informasi Toko dulu di Pengaturan.');
      return;
    }
    setSaving(true);
    try {
      await dbUpdate('storeSettings', store.id, { customerUrl: full });
      toast.success(
        'Alamat self order disimpan. Cetak ulang QR bila alamatnya berubah.',
      );
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <SectionCard
      title="Alamat web self order"
      icon={Globe}
      className="lg:col-span-2"
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Dipakai semua outlet sebagai alamat QR. Kosongkan untuk memakai alamat
        bawaan.
      </p>
      <form className="flex gap-2" onSubmit={(event) => void save(event)}>
        <Input
          className="h-12 min-w-0 flex-1"
          inputMode="url"
          autoCapitalize="none"
          aria-label="Alamat web self order"
          placeholder="https://self-moora.vercel.app"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <Button
          type="submit"
          className="h-12"
          disabled={saving || address.trim() === saved}
        >
          Simpan
        </Button>
      </form>
    </SectionCard>
  );
}
