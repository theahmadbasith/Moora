import { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { planImport, type ImportPlan } from '@/domain/product-import';
import ProductImport from '@/features/settings/components/ProductImport';
import { useDbTable, type Category, type Product } from '@/hooks/db-hooks';
import { exportAllDataToJSON, importAllDataFromJSON } from '@/lib/backup-utils';
import { readTable, saveProductTemplate } from '@/lib/excel-utils';
import { saveFile } from '@/lib/native';

export default function DataBackupTab({
  hasEditAccess,
}: {
  hasEditAccess: boolean;
}) {
  const { rows: categories, loading: noCategories } =
    useDbTable<Category>('categories');
  const { rows: products, loading: noProducts } =
    useDbTable<Product>('products');
  // Berkas yang diperiksa sebelum daftar termuat akan dianggap berisi produk baru semua.
  const loading = noCategories || noProducts;
  const [busy, setBusy] = useState('');
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [backup, setBackup] = useState<File | null>(null);

  const run = async (name: string, work: () => Promise<unknown>) => {
    setBusy(name);
    try {
      await work();
    } catch (e) {
      toast.error((e as Error).message || 'Gagal diproses. Coba lagi.');
    } finally {
      setBusy('');
    }
  };
  const row = (title: string, note: string, children: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-3 p-4">
      <div className="min-w-56 flex-1">
        <h3 className="font-medium">{title}</h3>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </div>
  );
  const action = (
    name: string,
    Icon: typeof Download,
    work: () => Promise<unknown>,
  ) => (
    <Button
      variant="outline"
      className="h-12 max-sm:w-full"
      disabled={!!busy}
      onClick={() => void run(name, work)}
    >
      {busy === name ? <Loader2 className="animate-spin" /> : <Icon />}
      {name}
    </Button>
  );
  const pick = (
    name: string,
    Icon: typeof Download,
    accept: string,
    onPick: (file: File) => void,
  ) => (
    <FileButton
      label={name}
      icon={<Icon />}
      accept={accept}
      busy={busy === name}
      disabled={!!busy || loading}
      className="max-sm:w-full"
      onPick={onPick}
    />
  );

  return (
    <div className="max-w-3xl space-y-6">
      <section>
        <h2 className="mb-2 px-1 font-semibold">Daftar produk dari Excel</h2>
        <div className="divide-y rounded-2xl border bg-card shadow-card">
          {row(
            'Berkas contoh',
            'Berisi kolom yang dikenali dan cara mengisinya.',
            action('Simpan contoh', FileSpreadsheet, async () => {
              if (await saveProductTemplate(categories.map((c) => c.name)))
                toast.success('Berkas contoh tersimpan.');
            }),
          )}
          {hasEditAccess &&
            row(
              'Masukkan produk',
              'Isi berkas diperiksa dulu sebelum disimpan.',
              pick(
                'Pilih berkas Excel',
                Upload,
                '.xlsx,.xls,.csv',
                (file) =>
                  void run('Pilih berkas Excel', async () =>
                    setPlan(
                      planImport(await readTable(file), categories, products),
                    ),
                  ),
              ),
            )}
        </div>
      </section>
      <section>
        <h2 className="mb-2 px-1 font-semibold">Cadangan seluruh data</h2>
        <div className="divide-y rounded-2xl border bg-card shadow-card">
          {row(
            'Simpan cadangan',
            'Semua data termasuk riwayat penjualan. Akun dan kata sandi tidak ikut. Perlu internet.',
            action('Simpan cadangan', Download, async () => {
              if (
                await saveFile(
                  `moora-cadangan-${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })}.json`,
                  await exportAllDataToJSON(),
                )
              )
                toast.success('Cadangan tersimpan.');
            }),
          )}
          {hasEditAccess &&
            row(
              'Pulihkan cadangan',
              'Menimpa menu, harga, stok, outlet, dan pengaturan. Riwayat penjualan tidak diubah.',
              pick('Pilih cadangan', RotateCcw, '.json', setBackup),
            )}
        </div>
      </section>
      {plan && <ProductImport plan={plan} onClose={() => setPlan(null)} />}
      {backup && (
        <ConfirmDialog
          title={`Pulihkan dari ${backup.name}?`}
          note="Menu, harga, stok, outlet, dan pengaturan saat ini ditimpa isi cadangan. Tindakan ini tidak bisa dibatalkan. Simpan cadangan data sekarang lebih dulu."
          action="Pulihkan"
          onConfirm={() =>
            run('Pilih cadangan', async () => {
              toast.success(
                `${await importAllDataFromJSON(backup)} data dipulihkan.`,
              );
            })
          }
          onClose={() => setBackup(null)}
        />
      )}
    </div>
  );
}
