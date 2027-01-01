import { useEffect, useState } from 'react';
import { Copy, Download, QrCode, ScanLine } from 'lucide-react';
import { toast } from 'sonner';
import CodeScanner from '@/components/CodeScanner';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { useDbQuery, type PaymentMethod } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { saveFile, shareToWhatsApp } from '@/lib/native';
import { convertQRIS, parseQRIS, validateQRIS } from '@/lib/qris-dinamis';
import { readQrImage } from '@/lib/read-code';
import { QrisCard } from './payment/QrisCard';

/** Membuat QRIS dengan nominal tertentu dari QRIS statis toko, di luar transaksi kasir. */
export default function QrisDinamisMenu() {
  const shops = useDbQuery<PaymentMethod>('paymentMethods').filter(
    (m) => m.category === 'qris' && m.qrisString,
  );
  const [source, setSource] = useState<string | null>(null);
  const [amount, setAmount] = useState(0);
  const [fee, setFee] = useState(0);
  const [camera, setCamera] = useState(false);
  const [image, setImage] = useState('');

  const code = (source ?? shops[0]?.qrisString ?? '').trim();
  const check = code ? validateQRIS(code) : null;
  const data = check?.valid ? parseQRIS(code) : null;
  const fixed = data?.method === 'dynamic';
  const result =
    data && !fixed && amount > 0
      ? convertQRIS(code, {
          amount,
          ...(fee > 0 && { fee: { type: 'fixed' as const, value: fee } }),
        })
      : '';
  useEffect(() => setImage(''), [result]);
  const total = amount + fee;
  const name = `QRIS ${data?.merchantName ?? 'Moora'} ${total}.png`.replace(
    /[\\/:*?"<>|]/g,
    '',
  );

  const attempt = (work: () => Promise<unknown>, done?: string) => () =>
    void work().then(
      (ok) => {
        if (done && ok !== false) toast.success(done);
      },
      (e) => {
        if ((e as Error).name !== 'AbortError')
          toast.error((e as Error).message || 'Gagal diproses.');
      },
    );
  const upload = async (file?: Blob | null) => {
    if (!file) return;
    const found = await readQrImage(file).catch(() => null);
    if (found) setSource(found);
    else
      toast.error('Kode QR tidak terbaca.', {
        description: 'Pakai gambar yang lebih terang dan tidak miring.',
      });
  };
  const money = (label: string, value: number, set: (n: number) => void) => (
    <label className="block text-sm font-medium">
      {label}
      <Input
        inputMode="numeric"
        placeholder="0"
        className="mt-1.5 h-14 text-xl font-semibold tabular-nums"
        value={value ? value.toLocaleString('id-ID') : ''}
        onChange={(e) => set(digits(e.target.value))}
      />
    </label>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 pb-10 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
        {shops.length > 1 && (
          <label className="block text-sm font-medium">
            QRIS toko
            <SelectBox
              label="QRIS toko"
              className="mt-1.5"
              value={shops.some((s) => s.qrisString === code) ? code : ''}
              onChange={(value) => setSource(value)}
              options={[
                ...(shops.some((s) => s.qrisString === code)
                  ? []
                  : [{ value: '', label: 'QRIS lain' }]),
                ...shops.map((s) => ({
                  value: s.qrisString ?? '',
                  label: s.name,
                })),
              ]}
            />
          </label>
        )}
        {data ? (
          <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
            QRIS atas nama <b>{data.merchantName}</b>, {data.merchantCity}
          </p>
        ) : (
          <p
            className={`rounded-xl border border-dashed p-4 text-sm ${check ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {check?.errors[0] ??
              'Belum ada QRIS toko. Pindai atau unggah QRIS yang ditempel di toko.'}
          </p>
        )}
        {fixed && (
          <p className="rounded-xl bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200">
            QRIS ini sudah memuat nominal {rp(data?.amount)}. Pakai QRIS statis,
            yang nominalnya kosong.
          </p>
        )}
        {money('Nominal (Rp)', amount, setAmount)}
        {money('Biaya tambahan (Rp), boleh kosong', fee, setFee)}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-12"
            onClick={() => setCamera(true)}
          >
            <ScanLine />
            Pindai QRIS lain
          </Button>
          <FileButton
            label="Unggah gambar"
            onPick={(file) => void upload(file)}
          />
        </div>
        <Disclosure title="Isi kodenya sendiri">
          <Textarea
            aria-label="Kode QRIS"
            rows={4}
            className="font-mono"
            value={code}
            onChange={(e) => setSource(e.target.value)}
            onPaste={(e) => {
              const f = [...e.clipboardData.files].find((x) =>
                x.type.startsWith('image/'),
              );
              if (f) {
                e.preventDefault();
                void upload(f);
              }
            }}
          />
        </Disclosure>
      </section>
      <section className="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
        {result ? (
          <div className="flex flex-col items-center gap-4">
            <QrisCard
              qrisString={result}
              onCanvasRendered={setImage}
              className="h-[435px] w-[300px] rounded-2xl border"
            />
            <p className="text-3xl font-semibold tabular-nums">{rp(total)}</p>
            <div className="grid w-full max-w-md grid-cols-3 gap-2">
              <Button
                className="h-12 px-2"
                disabled={!image}
                onClick={attempt(() =>
                  shareToWhatsApp({
                    fileName: name,
                    dataUrl: image,
                    text: `Pembayaran ${rp(total)} ke ${data?.merchantName}`,
                  }),
                )}
              >
                <WhatsAppIcon />
                WhatsApp
              </Button>
              <Button
                variant="outline"
                className="h-12 px-2"
                disabled={!image}
                onClick={attempt(() => saveFile(name, image), 'QRIS disimpan.')}
              >
                <Download />
                Simpan
              </Button>
              <Button
                variant="outline"
                className="h-12 px-2"
                onClick={attempt(
                  () => navigator.clipboard.writeText(result),
                  'Kode disalin.',
                )}
              >
                <Copy />
                Salin
              </Button>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              Uang yang masuk lewat QRIS ini tidak tercatat sebagai transaksi
              kasir.
            </p>
          </div>
        ) : (
          <EmptyState
            icon={QrCode}
            title="Isi nominal dulu"
            note="QRIS dengan nominal itu muncul di sini dan bisa langsung dipindai pembeli."
            className="min-h-80 content-center"
          />
        )}
      </section>
      <CodeScanner
        kind="qr"
        open={camera}
        onClose={() => setCamera(false)}
        onScan={setSource}
      />
    </div>
  );
}
