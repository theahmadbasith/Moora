import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import PhotoField from '@/components/photo/PhotoField';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { ColorPicker } from '@/components/ui/color-picker';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, SwitchRow } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { voucherFrom, voucherUntil } from '@/domain/cart';
import { jakartaDate } from '@/domain/dates';
import {
  dbInsert,
  dbUpdate,
  dbUploadFile,
  useDbQuery,
  type Product,
  type Voucher,
} from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { useThemeHex } from '@/hooks/use-theme-color';
import { ownColor } from './voucher-text';
import VoucherTicket from './VoucherTicket';

interface Props {
  voucher: Voucher | null;
  codes: string[];
  selfOrder: boolean;
  onClose: () => void;
}

const dayOf = (date: Date | null): string => (date ? jakartaDate(date) : '');
const shown = (value: number): string =>
  value ? value.toLocaleString('id-ID') : '';

export default function VoucherForm({
  voucher: old,
  codes,
  selfOrder,
  onClose,
}: Props) {
  const products = useDbQuery<Product>('products');
  const themeColor = useThemeHex();
  const [f, setF] = useState(() => ({
    code: old?.code ?? '',
    title: old?.title ?? '',
    description: old?.description ?? '',
    photo: old?.photo ?? '',
    color: ownColor(old),
    type: old?.type === 'nominal' ? 'nominal' : 'percentage',
    value: Number(old?.value) || 0,
    minSpend: Number(old?.minSpend) || 0,
    maxDiscount: Number(old?.maxDiscount) || 0,
    from: dayOf(old && voucherFrom(old)),
    until: dayOf(old && voucherUntil(old)),
    isActive: old?.isActive ?? true,
    showInCustomerApp: old?.showInCustomerApp === true,
    ids: (old?.applicableProductIds ?? []).map(String),
  }));
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  const percent = f.type === 'percentage';
  const code = f.code.trim().toUpperCase();
  const list = useMemo(() => {
    const word = search.trim().toLowerCase();
    return products
      .filter((p) => !word || p.name.toLowerCase().includes(word))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, search]);

  const data = {
    code,
    title: f.title.trim() || null,
    description: f.description.trim() || null,
    photo: f.photo || null,
    color: f.color || null,
    type: f.type,
    value: f.value,
    minSpend: f.minSpend || null,
    maxDiscount: (percent && f.maxDiscount) || null,
    isActive: f.isActive,
    showInCustomerApp: f.showInCustomerApp,
    applicableProductIds: f.ids,
    validFrom: f.from ? `${f.from}T00:00:00+07:00` : null,
    validUntil: f.until ? `${f.until}T23:59:59+07:00` : null,
  };

  const problem = (): string | null => {
    if (codes.some((other) => other.toUpperCase() === code))
      return `Kode ${code} sudah dipakai voucher lain.`;
    if (!f.value || (percent && f.value > 100))
      return percent
        ? 'Potongan harus 1 sampai 100 persen.'
        : 'Isi nilai potongannya.';
    if (f.from && f.until && f.from > f.until)
      return 'Tanggal mulai harus sebelum tanggal berakhir.';
    return null;
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const wrong = problem();
    if (wrong) return void toast.error(wrong);
    setBusy(true);
    try {
      const photo = f.photo.startsWith('data:')
        ? await dbUploadFile('vouchers', f.photo)
        : f.photo || null;
      const now = new Date().toISOString();
      await (old
        ? dbUpdate('vouchers', old.id!, { ...data, photo, updatedAt: now })
        : dbInsert('vouchers', {
            ...data,
            photo,
            createdAt: now,
            updatedAt: now,
          } as Voucher));
      toast.success('Voucher disimpan.');
      onClose();
    } catch (e) {
      toast.error(
        (e as Error).message || 'Voucher gagal disimpan.',
        f.photo.startsWith('data:')
          ? { description: 'Mengunggah foto memerlukan internet.' }
          : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const money = (
    key: 'minSpend' | 'maxDiscount',
    label: string,
    note: string,
  ) => (
    <Field label={label} htmlFor={`voucher-${key}`} note={note}>
      <Input
        id={`voucher-${key}`}
        inputMode="numeric"
        placeholder="Tanpa batas"
        className="h-12 rounded-xl text-base"
        value={shown(f[key])}
        onChange={(e) => set({ [key]: digits(e.target.value) })}
      />
    </Field>
  );

  return (
    <Dialog open onOpenChange={(on) => !on && !busy && onClose()}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b px-5 pb-4 pt-5 max-sm:pt-1">
          <DialogTitle>{old ? `Ubah ${old.code}` : 'Buat voucher'}</DialogTitle>
          <DialogDescription>
            Pelanggan atau kasir memasukkan kodenya saat membayar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex min-h-0 flex-auto flex-col">
          <div className="grid min-h-0 flex-auto items-start gap-5 overflow-y-auto overscroll-contain p-5 md:grid-cols-2 md:gap-6">
            <div className="space-y-4">
              <VoucherTicket voucher={data} />
              <PhotoField
                label="Foto voucher"
                aspectRatio={9 / 4}
                value={f.photo}
                onChange={(photo) => set({ photo })}
                note="Boleh kosong. Bagian kiri tertutup warna supaya tulisan terbaca."
              />
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Field label="Judul" htmlFor="voucher-judul">
                  <Input
                    id="voucher-judul"
                    maxLength={50}
                    placeholder="Diskon sore hari"
                    className="h-12 rounded-xl text-base"
                    value={f.title}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                </Field>
                <Field label="Warna">
                  <ColorPicker
                    label="Warna voucher"
                    compact
                    value={f.color || themeColor}
                    onChange={(color) => set({ color })}
                  />
                </Field>
              </div>
              <Field label="Keterangan" htmlFor="voucher-keterangan">
                <Input
                  id="voucher-keterangan"
                  maxLength={90}
                  placeholder="Berlaku untuk minuman dingin"
                  className="h-12 rounded-xl text-base"
                  value={f.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              </Field>
              {f.color && (
                <button
                  type="button"
                  className="-mt-2 min-h-9 text-sm font-medium text-primary"
                  onClick={() => set({ color: '' })}
                >
                  Pakai warna tema toko
                </button>
              )}
              <SwitchRow
                label="Voucher bisa dipakai"
                checked={f.isActive}
                onChange={(isActive) => set({ isActive })}
              />
              {selfOrder && (
                <SwitchRow
                  label="Tampilkan di self order"
                  note="Pelanggan melihat voucher ini dan memakainya sekali ketuk. Matikan untuk kode yang dibagikan khusus."
                  checked={f.showInCustomerApp}
                  onChange={(showInCustomerApp) => set({ showInCustomerApp })}
                />
              )}
            </div>

            <div className="space-y-4">
              <Field label="Kode" htmlFor="voucher-kode">
                <Input
                  id="voucher-kode"
                  required
                  maxLength={20}
                  pattern="[A-Za-z0-9\-]+"
                  title="Huruf, angka, dan tanda hubung"
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="h-12 rounded-xl font-mono text-base uppercase"
                  value={f.code}
                  onChange={(e) => set({ code: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Jenis">
                  <Segmented
                    label="Jenis potongan"
                    fill
                    value={f.type}
                    options={[
                      { value: 'percentage', label: 'Persen' },
                      { value: 'nominal', label: 'Rupiah' },
                    ]}
                    onChange={(type) => set({ type, value: 0 })}
                  />
                </Field>
                <Field label="Potongan" htmlFor="voucher-nilai">
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
                    >
                      {percent ? '%' : 'Rp'}
                    </span>
                    <Input
                      id="voucher-nilai"
                      required
                      inputMode="numeric"
                      className="h-12 rounded-xl pr-10 text-base"
                      value={shown(f.value)}
                      onChange={(e) => set({ value: digits(e.target.value) })}
                    />
                  </div>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {money(
                  'minSpend',
                  'Belanja minimal',
                  f.minSpend ? '' : 'Kosong: berapa pun',
                )}
                {percent ? (
                  money(
                    'maxDiscount',
                    'Potongan maksimal',
                    f.maxDiscount ? '' : 'Kosong: tanpa batas',
                  )
                ) : (
                  <span />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Mulai">
                  <DatePicker
                    label="Berlaku mulai"
                    placeholder="Sekarang"
                    clearable
                    max={f.until || undefined}
                    value={f.from}
                    onChange={(from) => set({ from })}
                  />
                </Field>
                <Field label="Berakhir">
                  <DatePicker
                    label="Berlaku sampai"
                    placeholder="Tanpa batas"
                    clearable
                    min={f.from || undefined}
                    value={f.until}
                    onChange={(until) => set({ until })}
                  />
                </Field>
              </div>
              <fieldset className="min-w-0">
                <legend className="text-sm font-medium">
                  Menu yang mendapat potongan
                </legend>
                <p className="mb-2 text-sm text-muted-foreground">
                  {f.ids.length
                    ? `${f.ids.length} menu dipilih`
                    : 'Semua menu. Centang bila hanya untuk menu tertentu.'}
                </p>
                {products.length > 8 && (
                  <SearchField
                    label="Cari menu voucher"
                    placeholder="Cari menu"
                    className="mb-2"
                    value={search}
                    onChange={setSearch}
                  />
                )}
                <div className="max-h-52 divide-y overflow-y-auto overscroll-contain rounded-xl border">
                  {list.map((p) => {
                    const id = String(p.id);
                    return (
                      <CheckRow
                        key={id}
                        checked={f.ids.includes(id)}
                        onChange={(on) =>
                          set({
                            ids: on
                              ? [...f.ids, id]
                              : f.ids.filter((x) => x !== id),
                          })
                        }
                        end={
                          <span className="text-sm tabular-nums text-muted-foreground">
                            {rp(p.price)}
                          </span>
                        }
                      >
                        {p.name}
                      </CheckRow>
                    );
                  })}
                  {!list.length && (
                    <p className="p-5 text-center text-sm text-muted-foreground">
                      Menu tidak ditemukan.
                    </p>
                  )}
                </div>
              </fieldset>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t bg-card px-5 py-3 md:flex md:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-12 md:px-6"
              disabled={busy}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" className="h-12 md:px-8" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}Simpan
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
