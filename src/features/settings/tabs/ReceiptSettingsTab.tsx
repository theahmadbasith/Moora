import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  ImagePlus,
  Italic,
  Loader2,
  Printer,
  Trash2,
  Underline,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SwitchRow } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChoiceTiles } from '@/components/ui/segmented';
import { Slider } from '@/components/ui/slider';
import { SectionCard } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  readReceiptConfig,
  storeReceiptConfig,
  type FooterBlock,
  type LineStyle,
  type ReceiptConfig,
} from '@/domain/receipt';
import {
  dbUpdate,
  dbUploadFile,
  type StoreSettings,
  type Transaction,
} from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { receiptPrinter } from '@/lib/printer';
import { cn } from '@/lib/utils';
import PhotoCropModal from '@/components/photo/PhotoCropModal';
import { ReceiptPaper } from '@/features/sales/components/ReceiptPaper';

const SAMPLE: Transaction = {
  receiptNumber: 'PST-270101-A7F3-0042',
  queueNumber: 'A42',
  date: new Date(2027, 0, 1, 14, 30).toISOString(),
  status: 'lunas',
  cashierName: 'Sari',
  customerName: 'Budi',
  tableNumber: 'Lantai 1 - 4',
  subtotal: 69000,
  discountType: 'nominal',
  discountValue: 5000,
  discountAmount: 5000,
  taxAmount: 0,
  adminFee: 0,
  total: 64000,
  paymentMethodId: 'tunai',
  paymentAmount: 100000,
  change: 36000,
  profit: 0,
  payments: [{ methodName: 'Tunai', amount: 100000 }],
};
const SAMPLE_ITEMS = [
  {
    productName: 'Kopi Susu Gula Aren',
    quantity: 2,
    price: 18000,
    subtotal: 41000,
    discountAmount: 5000,
    selectedVariants: [{ optionName: 'Besar', price: 5000 }],
    notes: 'Less sugar',
  },
  {
    productName: 'Nasi Goreng Kampung',
    quantity: 1,
    price: 28000,
    subtotal: 28000,
  },
];

function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{legend}</p>
      <ChoiceTiles
        label={legend}
        columns={options.length as 2 | 3 | 4}
        value={value}
        onChange={onChange}
        options={options.map(([id, label]) => ({ value: id, label }))}
      />
    </div>
  );
}

export default function ReceiptSettings({
  storeSettings,
  hasEditAccess,
}: {
  storeSettings: StoreSettings | undefined;
  hasEditAccess: boolean;
}) {
  const saved = useMemo(
    () => readReceiptConfig(storeSettings as Record<string, any> | undefined),
    [storeSettings],
  );
  const [draft, setDraft] = useState<ReceiptConfig | null>(null);
  const c = draft ?? saved;
  const set = (patch: Partial<ReceiptConfig>) => setDraft({ ...c, ...patch });
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const slip = useSlip('Contoh-Struk', receiptPrinter);

  const save = async () => {
    setSaving(true);
    try {
      const footerImage = c.footerImage.startsWith('data:')
        ? await dbUploadFile(
            `stores/${storeSettings!.id}/receipt`,
            c.footerImage,
          )
        : c.footerImage;
      await dbUpdate(
        'storeSettings',
        storeSettings!.id!,
        storeReceiptConfig({ ...c, footerImage }),
      );
      setDraft(null);
      toast.success('Tampilan struk disimpan.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const setLine = (at: 0 | 1, text: string) =>
    set({ lines: at === 0 ? [text, c.lines[1]] : [c.lines[0], text] });
  const setStyle = (at: 0 | 1, patch: Partial<LineStyle>) => {
    const next = { ...c.styles[at], ...patch };
    set({ styles: at === 0 ? [next, c.styles[1]] : [c.styles[0], next] });
  };
  const move = (at: number, by: number) => {
    const order = [...c.order];
    [order[at], order[at + by]] = [order[at + by], order[at]];
    set({ order });
  };

  if (!storeSettings)
    return (
      <div
        aria-label="Memuat pengaturan struk"
        className="h-96 animate-pulse rounded-2xl bg-muted"
      />
    );

  const block = (id: FooterBlock, at: number) => {
    const line = id === 'line1' ? 0 : 1;
    return (
      <li key={id} className="space-y-3 rounded-xl border p-3.5">
        <div className="flex items-center gap-1">
          <b className="flex-1 text-sm">
            {id === 'image' ? 'Gambar atau QR' : `Teks ${line + 1}`}
          </b>
          {id !== 'image' &&
            (
              [
                ['bold', Bold, 'Tebal'],
                ['italic', Italic, 'Miring'],
                ['underline', Underline, 'Garis bawah'],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                aria-label={`${label} teks ${line + 1}`}
                aria-pressed={c.styles[line][key]}
                onClick={() => setStyle(line, { [key]: !c.styles[line][key] })}
                className={cn(
                  'grid h-11 w-10 place-items-center rounded-lg',
                  c.styles[line][key]
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground',
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          {id === 'image' && (
            <Switch
              aria-label="Tampilkan gambar atau QR"
              checked={c.showFooterImage}
              onCheckedChange={(showFooterImage) => set({ showFooterImage })}
            />
          )}
          <button
            type="button"
            aria-label="Naikkan"
            disabled={at === 0}
            onClick={() => move(at, -1)}
            className="grid h-11 w-10 place-items-center text-muted-foreground disabled:opacity-30"
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Turunkan"
            disabled={at === c.order.length - 1}
            onClick={() => move(at, 1)}
            className="grid h-11 w-10 place-items-center text-muted-foreground disabled:opacity-30"
          >
            <ArrowDown className="size-4" />
          </button>
        </div>
        {id !== 'image' ? (
          <Textarea
            aria-label={`Teks ${line + 1}`}
            rows={2}
            maxLength={200}
            value={c.lines[line]}
            onChange={(e) => setLine(line, e.target.value)}
          />
        ) : (
          c.showFooterImage && (
            <div className="space-y-3">
              <Choice
                legend="Isi"
                value={c.footerType}
                options={[
                  ['image', 'Gambar'],
                  ['qrcode', 'Kode QR'],
                ]}
                onChange={(footerType) => set({ footerType })}
              />
              {c.footerType === 'qrcode' ? (
                <div className="space-y-2">
                  <Label htmlFor="qr-struk">Tautan di QR</Label>
                  <Input
                    id="qr-struk"
                    inputMode="url"
                    className="h-12 text-base"
                    placeholder="https://instagram.com/tokoanda"
                    value={c.footerQr}
                    onChange={(e) => set({ footerQr: e.target.value })}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {c.footerImage && (
                    <img
                      src={c.footerImage}
                      alt="Gambar bawah struk"
                      className="h-14 w-14 rounded-lg border bg-white object-contain"
                    />
                  )}
                  <FileButton
                    label={c.footerImage ? 'Ganti gambar' : 'Pilih gambar'}
                    icon={<ImagePlus />}
                    className="flex-1"
                    onPick={setFile}
                  />
                  {c.footerImage && (
                    <Button
                      type="button"
                      variant="outline"
                      className="size-12 p-0 text-destructive"
                      aria-label="Hapus gambar"
                      onClick={() => set({ footerImage: '' })}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        )}
      </li>
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_29rem]">
      <fieldset
        disabled={!hasEditAccess || saving}
        className="min-w-0 space-y-4"
      >
        <SectionCard title="Tampilan" bodyClassName="space-y-5">
          <Choice
            legend="Tata letak"
            value={c.template}
            options={[
              ['fnb', 'Kafe'],
              ['classic', 'Klasik'],
              ['minimarket', 'Minimarket'],
              ['minimalis', 'Ringkas'],
            ]}
            onChange={(template) => set({ template })}
          />
          <Choice
            legend="Lebar kertas"
            value={c.paper}
            options={[
              ['58mm', '58 mm'],
              ['80mm', '80 mm'],
            ]}
            onChange={(paper) => set({ paper })}
          />
          <Choice
            legend="Huruf"
            value={c.font}
            options={[
              ['monospace', 'Mono'],
              ['courier', 'Courier'],
              ['sans-serif', 'Biasa'],
              ['receipt-font', 'Rapat'],
            ]}
            onChange={(font) => set({ font })}
          />
          <div>
            <Label id="ukuran-huruf" className="mb-3 block">
              Ukuran huruf {c.size}
            </Label>
            <Slider
              aria-labelledby="ukuran-huruf"
              min={9}
              max={18}
              step={1}
              value={[c.size]}
              onValueChange={([size]) => set({ size })}
            />
          </div>
          <Choice
            legend="Jarak baris"
            value={c.lineHeight}
            options={[
              ['tight', 'Rapat'],
              ['normal', 'Sedang'],
              ['relaxed', 'Longgar'],
            ]}
            onChange={(lineHeight) => set({ lineHeight })}
          />
          <SwitchRow
            label="Logo toko"
            note={
              storeSettings.logo
                ? 'Dicetak hitam putih di bagian atas'
                : 'Unggah logo di Informasi Toko'
            }
            checked={c.showLogo}
            disabled={!storeSettings.logo}
            onChange={(showLogo) => set({ showLogo })}
          />
        </SectionCard>
        <SectionCard title="Bagian bawah struk">
          <ul className="space-y-3">{c.order.map(block)}</ul>
        </SectionCard>
      </fieldset>
      <section
        aria-label="Pratinjau struk"
        className="space-y-3 rounded-2xl border bg-card p-4 lg:sticky lg:top-0"
      >
        <div className="max-h-[60vh] overflow-auto rounded-xl bg-muted p-3 lg:max-h-[calc(100dvh-16rem)]">
          <ReceiptPaper
            ref={slip.ref}
            config={c}
            store={storeSettings}
            order={SAMPLE}
            items={SAMPLE_ITEMS}
            methodName="Tunai"
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-12"
            disabled={!!slip.busy}
            onClick={() => void slip.print()}
          >
            {slip.busy ? <Loader2 className="animate-spin" /> : <Printer />}
            Cetak contoh
          </Button>
          <Button
            className="h-12 flex-1"
            disabled={!hasEditAccess || !draft || saving}
            onClick={() => void save()}
          >
            {saving && <Loader2 className="animate-spin" />}Simpan
          </Button>
        </div>
      </section>
      <PhotoCropModal
        open={!!file}
        onOpenChange={(open) => !open && setFile(null)}
        file={file}
        onCropped={(footerImage) => {
          set({ footerImage, footerType: 'image' });
          setFile(null);
        }}
      />
    </div>
  );
}
