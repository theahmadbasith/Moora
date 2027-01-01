import { CheckCircle2, CloudOff, CloudUpload } from 'lucide-react';
import { format } from 'date-fns';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useSync } from '@/data/sync';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Keadaan koneksi di bilah atas. Diam saat semuanya normal. */
export default function OfflineSyncStatus() {
  const t = useT();
  const { online, pending, resuming, lastSyncedAt } = useSync();
  const waiting = pending > 0 || resuming;
  if (online && !waiting) return null;
  const label = !online ? 'Tanpa internet' : 'Mengirim data';
  const Icon = online ? CloudUpload : CloudOff;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t(label)}
          className={cn(
            'flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium',
            online
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
              : 'bg-red-500/10 text-red-700 dark:text-red-400',
          )}
        >
          <Icon className="size-[18px]" />
          <span className="hidden md:inline">{t(label)}</span>
          {pending > 0 && <span className="tabular-nums">{pending}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 text-sm">
        <p className="font-semibold">
          {t(
            online
              ? 'Data sedang dikirim ke server'
              : 'Kasir tetap bisa dipakai',
          )}
        </p>
        <p className="leading-relaxed text-muted-foreground">
          {t(
            online
              ? 'Biarkan aplikasi terbuka sampai tanda ini hilang.'
              : 'Transaksi dan struk tetap jalan. Semuanya tersimpan di perangkat ini dan dikirim sendiri saat internet kembali.',
          )}
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          {waiting ? (
            <>
              <CloudUpload className="size-4 shrink-0" />
              {pending > 0
                ? `${pending} ${t('perubahan menunggu dikirim')}`
                : t('Masih ada data dari sesi sebelumnya')}
            </>
          ) : (
            <>
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              {t('Tidak ada data yang tertunda')}
            </>
          )}
        </p>
        {lastSyncedAt && (
          <p className="text-xs text-muted-foreground">
            {t('Terakhir terkirim')}{' '}
            {format(new Date(lastSyncedAt), 'dd/MM/yyyy HH:mm')}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
