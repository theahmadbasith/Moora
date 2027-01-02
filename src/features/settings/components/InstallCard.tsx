import { Download, Share, SquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { installWeb, useInstallWay } from '@/lib/install';

/** Memasang versi web ke layar utama. Tidak tampil bila sudah terpasang atau dibuka dari APK dan EXE. */
export default function InstallCard() {
  const way = useInstallWay();
  if (!way) return null;
  return (
    <section
      aria-label="Pasang Moora POS"
      className="rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <img src="/logo.svg" alt="" className="size-12 shrink-0" />
        <div className="min-w-0">
          <h3 className="font-semibold">Pasang Moora POS</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            Dibuka langsung dari layar utama, tampil penuh tanpa bilah browser,
            dan tetap terbuka saat internet putus.
          </p>
        </div>
      </div>
      {way === 'siap' ? (
        <Button
          className="mt-4 h-12 w-full sm:w-auto"
          onClick={() => void installWeb()}
        >
          <Download />
          Pasang di perangkat ini
        </Button>
      ) : (
        <ol className="mt-4 space-y-2.5 text-sm">
          <li className="flex items-center gap-3">
            <Share className="size-5 shrink-0 text-primary" />
            Ketuk tombol Bagikan di Safari.
          </li>
          <li className="flex items-center gap-3">
            <SquarePlus className="size-5 shrink-0 text-primary" />
            Pilih Tambah ke Layar Utama, lalu Tambah.
          </li>
        </ol>
      )}
    </section>
  );
}
