import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  ScanLine,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Disclosure } from '@/components/ui/disclosure';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import PaymentLogo from '@/components/PaymentLogo';
import { EmptyState, SectionCard } from '@/components/ui/surface';
import { useOutletFeatures } from '@/data/features';
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  dbWriteMany,
  useDbQuery,
  type PaymentMethod,
} from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { parseQRIS, validateQRIS } from '@/lib/qris-dinamis';
import { readQrImage } from '@/lib/read-code';
import { cn } from '@/lib/utils';
import MidtransKeyCard from './MidtransKeyCard';

const KINDS = [
  ['tunai', 'Tunai', 'tunai'],
  ['qris', 'QRIS', 'qris'],
  ['transfer', 'Transfer', 'transfer'],
  ['e-wallet', 'E-wallet', 'ewallet'],
  ['lainnya', 'Lainnya', 'lainnya'],
] as const;
const BRANDS: Record<string, [string, string][]> = {
  transfer: [
    ['bca', 'BCA'],
    ['bri', 'BRI'],
    ['bni', 'BNI'],
    ['mandiri', 'Mandiri'],
    ['seabank', 'SeaBank'],
  ],
  'e-wallet': [
    ['dana', 'DANA'],
    ['gopay', 'GoPay'],
    ['ovo', 'OVO'],
    ['shopeepay', 'ShopeePay'],
    ['linkaja', 'LinkAja'],
  ],
};
const online = (m: PaymentMethod) =>
  m.category !== 'tunai' && m.provider === 'midtrans';
function detail(m: PaymentMethod): string {
  if (online(m)) return 'Lewat Midtrans, lunas otomatis';
  if (m.category === 'qris')
    return m.qrisString
      ? 'QRIS toko, nominal terisi otomatis'
      : 'QRIS toko belum diisi';
  return (
    [m.accountNumber, m.accountName].filter(Boolean).join(', ') ||
    (KINDS.find((k) => k[0] === m.category)?.[1] ?? 'Lainnya')
  );
}

export default function PaymentMethodsTab({
  hasEditAccess: edit,
}: {
  hasEditAccess: boolean;
}) {
  const raw = useDbQuery<PaymentMethod>('paymentMethods');
  const methods = useMemo(
    () => [...raw].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [raw],
  );
  const [form, setForm] = useState<PaymentMethod | 'baru' | null>(null);
  const [remove, setRemove] = useState<PaymentMethod | null>(null);
  const move = (from: number, to: number) => {
    const next = [...methods];
    next.splice(to, 0, ...next.splice(from, 1));
    dbWriteMany(
      'paymentMethods',
      next.map((m, sortOrder) => ({ id: m.id!, data: { sortOrder } })),
    ).catch((e) =>
      toast.error((e as Error).message || 'Urutan gagal disimpan.'),
    );
  };
  const drag = useDragOrder(move);
  return (
    <div className="space-y-4">
      {methods.length ? (
        <SectionCard
          title="Metode pembayaran"
          note="Urutan ini dipakai di layar kasir."
          bodyClassName="px-0 pb-0 sm:px-0 sm:pb-0"
          action={
            edit && (
              <Button className="h-11" onClick={() => setForm('baru')}>
                <Plus />
                Tambah
              </Button>
            )
          }
        >
          <ul className="divide-y border-t">
            {methods.map((method, index) => (
              <li
                key={String(method.id)}
                {...drag.item(index)}
                className={cn(
                  'flex items-center gap-3 bg-card px-3.5 py-3 sm:px-5',
                  TARGET,
                )}
              >
                {edit && (
                  <span
                    {...drag.handle(index)}
                    className={cn(HANDLE, '-mx-2.5')}
                  >
                    <GripVertical className="size-5" />
                  </span>
                )}
                <PaymentLogo method={method} className="h-10 w-14 p-1.5" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold leading-snug">
                    {method.name}
                  </p>
                  <p
                    className={cn(
                      'line-clamp-2 text-sm leading-snug text-muted-foreground',
                      method.category === 'qris' &&
                        !online(method) &&
                        !method.qrisString &&
                        'font-medium text-destructive',
                    )}
                  >
                    {detail(method)}
                  </p>
                </div>
                {edit && (
                  <div className="flex shrink-0 items-center">
                    <span className="hidden sm:flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        aria-label={`Naikkan ${method.name}`}
                        disabled={!index}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        aria-label={`Turunkan ${method.name}`}
                        disabled={index === methods.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDown />
                      </Button>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      aria-label={`Ubah ${method.name}`}
                      onClick={() => setForm(method)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10 text-destructive hover:text-destructive"
                      aria-label={`Hapus ${method.name}`}
                      onClick={() => setRemove(method)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : (
        <EmptyState
          icon={Wallet}
          title="Belum ada metode pembayaran"
          note="Kasir hanya menerima tunai sampai ditambahkan."
          action={
            edit && (
              <Button className="h-12" onClick={() => setForm('baru')}>
                <Plus />
                Tambah metode
              </Button>
            )
          }
        />
      )}
      {edit && <MidtransKeyCard />}
      {form && (
        <Form
          method={form === 'baru' ? null : form}
          order={methods.length}
          onClose={() => setForm(null)}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.name}?`}
          note="Kasir dan pelanggan tidak bisa memilihnya lagi. Transaksi lama tidak berubah."
          done="Metode dihapus."
          onConfirm={() => dbDelete('paymentMethods', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

function Form({
  method: old,
  order,
  onClose,
}: {
  method: PaymentMethod | null;
  order: number;
  onClose: () => void;
}) {
  const [f, setF] = useState({
    name: old?.name ?? '',
    category: old?.category ?? 'qris',
    provider: old && online(old) ? 'midtrans' : 'manual',
    qrisString: old?.qrisString ?? '',
    bankName: old?.bankName ?? '',
    iconName: old?.iconName ?? '',
    accountNumber: old?.accountNumber ?? '',
    accountName: old?.accountName ?? '',
  });
  const { selfOrder } = useOutletFeatures();
  const [camera, setCamera] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof f>) => setF((was) => ({ ...was, ...part }));
  const brands = BRANDS[f.category];
  const manual = f.provider === 'manual';
  const needsQris = f.category === 'qris' && manual;
  const qris = f.qrisString.trim();
  const problem = qris ? validateQRIS(qris).errors[0] : undefined;
  const merchant = qris && !problem ? parseQRIS(qris).merchantName : '';

  const upload = async (file?: File) => {
    if (!file) return;
    const code = await readQrImage(file).catch(() => null);
    if (code) set({ qrisString: code });
    else
      toast.error('Kode QR tidak terbaca.', {
        description: 'Pakai gambar yang lebih terang dan tidak miring.',
      });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsQris && (!qris || problem))
      return void toast.error(
        problem ?? 'Pindai atau unggah QRIS tokonya dulu.',
      );
    // Isian jenis lain dikosongkan supaya tidak muncul di struk.
    const own = !!brands && manual;
    const data = {
      name: f.name.trim(),
      category: f.category,
      provider: f.category === 'qris' || brands ? f.provider : 'manual',
      qrisString: needsQris ? qris : null,
      bankName: own ? f.bankName || null : null,
      iconName: own ? f.iconName || null : null,
      accountNumber: own ? f.accountNumber.trim() || null : null,
      accountName: own ? f.accountName.trim() || null : null,
    };
    setBusy(true);
    try {
      await (old
        ? dbUpdate('paymentMethods', old.id!, data)
        : dbInsert('paymentMethods', {
            ...data,
            sortOrder: order,
            isDefault: false,
            createdAt: new Date().toISOString(),
          }));
      toast.success('Metode disimpan.');
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Metode gagal disimpan.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="max-w-lg overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>
            {old ? `Ubah ${old.name}` : 'Tambah metode pembayaran'}
          </DialogTitle>
          <DialogDescription>
            Muncul di kasir{selfOrder && ' dan self order'}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4 text-sm">
          <div
            role="group"
            aria-label="Jenis"
            className="grid grid-cols-5 gap-1.5"
          >
            {KINDS.map(([id, label, img]) => (
              <button
                key={id}
                type="button"
                aria-pressed={f.category === id}
                onClick={() =>
                  set({
                    category: id,
                    name:
                      f.name && !KINDS.some((k) => k[1] === f.name)
                        ? f.name
                        : label,
                    iconName: '',
                    bankName: '',
                  })
                }
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-medium',
                  f.category === id &&
                    'border-primary bg-primary/5 ring-2 ring-primary',
                )}
              >
                <span className="block h-8 w-full rounded bg-white p-1">
                  <img
                    src={`/ico/${img}.svg`}
                    alt=""
                    className="size-full object-contain"
                  />
                </span>
                {label}
              </button>
            ))}
          </div>
          {(f.category === 'qris' || brands) && (
            <div>
              <Segmented
                label="Cara diterima"
                fill
                value={f.provider}
                options={[
                  { value: 'manual', label: 'Langsung ke toko' },
                  { value: 'midtrans', label: 'Lewat Midtrans' },
                ]}
                onChange={(provider) => set({ provider })}
              />
              <p className="mt-1.5 text-muted-foreground">
                {manual
                  ? 'Tanpa biaya. Kasir memeriksa uang masuk sebelum menekan lunas.'
                  : 'Lunas otomatis. Biaya Midtrans ditambahkan ke tagihan pelanggan.'}
              </p>
            </div>
          )}
          {brands && manual && (
            <div
              role="group"
              aria-label="Merek"
              className="grid grid-cols-5 gap-1.5"
            >
              {brands.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={f.iconName === id}
                  onClick={() =>
                    set({
                      iconName: id,
                      bankName: label,
                      name:
                        f.category === 'transfer' ? `Transfer ${label}` : label,
                    })
                  }
                  className={cn(
                    'h-14 rounded-xl border bg-white p-2',
                    f.iconName === id && 'border-primary ring-2 ring-primary',
                  )}
                >
                  <img
                    src={`/ico/${id}.svg`}
                    alt=""
                    className="size-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
          <label className="block font-medium">
            Nama
            <Input
              required
              maxLength={40}
              className="mt-1.5 h-12 text-base"
              value={f.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </label>
          {brands && manual && (
            <div className="grid grid-cols-2 gap-3">
              <label className="font-medium">
                {f.category === 'transfer' ? 'Nomor rekening' : 'Nomor HP'}
                <Input
                  inputMode="numeric"
                  className="mt-1.5 h-12 text-base"
                  value={f.accountNumber}
                  onChange={(e) => set({ accountNumber: e.target.value })}
                />
              </label>
              <label className="font-medium">
                Atas nama
                <Input
                  className="mt-1.5 h-12 text-base"
                  value={f.accountName}
                  onChange={(e) => set({ accountName: e.target.value })}
                />
              </label>
            </div>
          )}
          {needsQris && (
            <div
              aria-label="QRIS toko"
              role="group"
              className={cn(
                'space-y-2 rounded-xl border p-3',
                dropping && 'border-dashed border-primary bg-primary/5',
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setDropping(true);
              }}
              onDragLeave={() => setDropping(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropping(false);
                void upload(e.dataTransfer.files[0]);
              }}
            >
              <p className="font-medium">QRIS toko</p>
              {merchant ? (
                <p className="rounded-lg bg-emerald-100 p-2.5 text-emerald-950">
                  Terbaca atas nama <b>{merchant}</b>
                </p>
              ) : (
                <p
                  className={cn(
                    'text-muted-foreground',
                    problem && 'text-destructive',
                  )}
                >
                  {problem ??
                    'Pindai QRIS statis yang ditempel di toko, atau seret gambarnya ke sini. Nominal diisi otomatis tiap transaksi.'}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12"
                  onClick={() => setCamera(true)}
                >
                  <ScanLine />
                  Pindai
                </Button>
                <FileButton
                  label="Unggah gambar"
                  icon={<Upload />}
                  className="h-12"
                  onPick={(file) => void upload(file)}
                />
              </div>
              <Disclosure title="Isi kodenya sendiri" className="bg-card">
                <Input
                  aria-label="Kode QRIS"
                  className="h-11 font-mono"
                  value={f.qrisString}
                  onChange={(e) => set({ qrisString: e.target.value })}
                />
              </Disclosure>
            </div>
          )}
          <Button
            type="submit"
            className="h-12 w-full text-base"
            disabled={busy}
          >
            {busy && <Loader2 className="animate-spin" />}Simpan
          </Button>
        </form>
        <CodeScanner
          kind="qr"
          open={camera}
          onClose={() => setCamera(false)}
          onScan={(code) => set({ qrisString: code })}
        />
      </DialogContent>
    </Dialog>
  );
}
