import { CheckCircle2, Download, Loader2, RefreshCw } from 'lucide-react';
import { version } from '../../../../package.json';
import { DownloadButtons } from '@/components/AppOnlyNote';
import { Button } from '@/components/ui/button';
import { fileSize } from '@/domain/release';
import {
  checkForUpdate,
  installUpdate,
  openInstallPermission,
  updateTarget,
  useUpdates,
  type UpdateState,
} from '@/lib/updates';
import { cn } from '@/lib/utils';

const BUSY = ['memeriksa', 'mengunduh', 'memasang'];

function statusText({ step, release, percent }: UpdateState): string {
  switch (step) {
    case 'memeriksa':
      return 'Memeriksa versi terbaru.';
    case 'terbaru':
      return 'Aplikasi ini sudah versi terbaru.';
    case 'tersedia':
    case 'gagal':
      return release && release.version !== version
        ? `Versi ${release.version} siap dipasang.`
        : 'Pemeriksaan belum berhasil.';
    case 'butuh-izin':
      return 'Izinkan Moora POS memasang aplikasi. Setelah Anda kembali, pemasangannya lanjut sendiri.';
    case 'mengunduh':
      return `Mengunduh versi ${release?.version}, ${percent}%.`;
    case 'memasang':
      return 'Unduhan selesai. Setujui pemasangan bila perangkat bertanya.';
    default:
      return 'Ketuk tombol untuk mencari versi baru.';
  }
}

/** Memeriksa, mengunduh, dan memasang versi baru tanpa keluar dari aplikasi. */
export default function UpdateCard({
  plain,
}: {
  /** Tanpa bingkai dan judul, untuk ditaruh di dalam modal. */ plain?: boolean;
}) {
  const state = useUpdates();
  const target = updateTarget();
  const { step, release, percent, error, checkedAt } = state;
  const busy = BUSY.includes(step);
  const file = target ? release?.files[target] : undefined;
  const offer = ['tersedia', 'butuh-izin', 'mengunduh', 'memasang'].includes(
    step,
  );

  if (!target)
    return (
      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
        <div>
          <h3 className="font-semibold">Aplikasi Moora POS</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            Versi web selalu yang terbaru. Aplikasinya menambah cetak langsung
            ke printer, laci uang, dan widget layar utama.
          </p>
        </div>
        <DownloadButtons />
      </section>
    );

  return (
    <section
      aria-label="Pembaruan aplikasi"
      className={cn(
        'space-y-4',
        !plain && 'rounded-2xl border bg-card p-4 shadow-card sm:p-5',
      )}
    >
      <div className="flex items-start gap-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          {busy ? (
            <Loader2 className="size-5 animate-spin" />
          ) : step === 'terbaru' ? (
            <CheckCircle2 className="size-5" />
          ) : (
            <RefreshCw className="size-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          {!plain && <h3 className="font-semibold">Pembaruan</h3>}
          <p
            role="status"
            className="mt-0.5 text-sm leading-snug text-muted-foreground"
          >
            {statusText(state)}
          </p>
          {checkedAt && !busy && (
            <p className="mt-1 text-xs text-muted-foreground">
              Diperiksa{' '}
              {new Date(checkedAt).toLocaleString('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>
      </div>

      {(step === 'mengunduh' || step === 'memasang') && (
        <div
          role="progressbar"
          aria-label="Kemajuan unduhan"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {offer && !!release?.notes.length && (
        <div className="rounded-xl bg-muted/60 p-3.5">
          <p className="mb-1.5 text-sm font-semibold">
            Yang baru di {release.version}
          </p>
          <ul className="list-disc space-y-1 pl-4 text-sm leading-snug text-muted-foreground">
            {release.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {step === 'butuh-izin' && (
          <Button
            variant="outline"
            className="h-12 max-sm:w-full"
            onClick={() => void openInstallPermission()}
          >
            Buka izin Android
          </Button>
        )}
        {offer || (step === 'gagal' && file && release?.version !== version) ? (
          <Button
            className="h-12 max-sm:w-full"
            disabled={busy || !file}
            onClick={() => void installUpdate()}
          >
            <Download />
            {step === 'gagal' ? 'Coba pasang lagi' : 'Pasang sekarang'}
            {file && (
              <span className="font-normal opacity-80">
                {fileSize(file.size)}
              </span>
            )}
          </Button>
        ) : (
          <Button
            variant="outline"
            className="h-12 max-sm:w-full"
            disabled={busy}
            onClick={() => void checkForUpdate()}
          >
            <RefreshCw />
            Periksa pembaruan
          </Button>
        )}
      </div>
    </section>
  );
}
