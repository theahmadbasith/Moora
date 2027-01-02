import { useState } from 'react';
import { SelectBox } from '@/components/ui/select-box';
import { deviceCode, QUEUE_LETTERS, setQueueLetter } from '@/lib/device-code';
import { isInstalled } from '@/lib/install';
import { getPlatform, isNative } from '@/lib/native';
import { useSync } from '@/data/sync';
import { cn } from '@/lib/utils';

const NAMES: Record<string, string> = {
  android: 'Android',
  ios: 'iOS',
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
  web: 'Browser',
};

/** Nama dan versi mesin saja. Teks lengkapnya panjang dan tidak berarti bagi pengguna. */
function engine(): string {
  const found =
    /(Edg|Firefox|Chrome)\/(\d+)/.exec(navigator.userAgent) ??
    /(Version)\/(\d+)/.exec(navigator.userAgent);
  if (!found) return 'Tidak dikenal';
  const name = { Edg: 'Edge', Version: 'Safari' }[found[1]] ?? found[1];
  return `${name} ${found[2]}`;
}

/** Keterangan yang biasanya ditanyakan saat ada masalah di perangkat. */
export default function DiagnosticsPanel() {
  const [code, setCode] = useState(deviceCode);
  const { online, pending, lastSyncedAt } = useSync();
  const printer: Record<string, any> = (() => {
    try {
      return JSON.parse(
        localStorage.getItem('moora_printer_test_status') || '{}',
      );
    } catch {
      return {};
    }
  })();
  const tests = Object.entries(printer)
    .map(([name, r]) => `${name}: ${r?.ok ? 'berhasil' : 'gagal'}`)
    .join(', ');
  const rows: [string, string, boolean?][] = [
    ['Jenis', NAMES[getPlatform()] ?? getPlatform()],
    [
      'Dipakai sebagai',
      isNative()
        ? 'Aplikasi terpasang'
        : isInstalled()
          ? 'Web yang dipasang'
          : 'Halaman web',
    ],
    ['Kode perangkat', code],
    ['Internet', online ? 'Tersambung' : 'Terputus', !online],
    [
      'Menunggu dikirim',
      pending ? `${pending} perubahan` : 'Tidak ada',
      pending > 0,
    ],
    [
      'Terakhir terkirim',
      lastSyncedAt
        ? new Date(lastSyncedAt).toLocaleString('id-ID', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Belum ada',
    ],
    ['Tes printer', tests || 'Belum pernah'],
    ['Mesin halaman', engine()],
  ];
  return (
    <section
      aria-label="Keadaan perangkat"
      className="overflow-hidden rounded-2xl border bg-card shadow-card"
    >
      <h3 className="px-4 pt-4 font-semibold sm:px-5">Keadaan perangkat</h3>
      <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Huruf nomor antrian</p>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
            Nomor di perangkat ini diawali {code[0]}, misalnya {code[0]}1. Pakai
            huruf berbeda di tiap tablet.
          </p>
        </div>
        <SelectBox
          label="Huruf nomor antrian"
          className="w-20 shrink-0"
          value={code[0]}
          onChange={(value) => {
            setQueueLetter(value);
            setCode(deviceCode());
          }}
          options={QUEUE_LETTERS.map((l) => ({ value: l, label: l }))}
        />
      </div>
      <dl className="divide-y border-t text-sm">
        {rows.map(([label, value, warn]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5"
          >
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                'min-w-0 break-words text-right font-medium',
                warn && 'text-amber-700 dark:text-amber-300',
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
