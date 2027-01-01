import { getPlatform, isNative } from '@/lib/native';
import { useSync } from '@/data/sync';

const NAMES: Record<string, string> = { android: 'Android', ios: 'iOS', windows: 'Windows', linux: 'Linux', macos: 'macOS', web: 'Browser' };

/** Keterangan yang biasanya ditanyakan saat ada masalah di perangkat. */
export default function DiagnosticsPanel() {
  const { online, pending, lastSyncedAt } = useSync();
  const printer: Record<string, any> = (() => { try { return JSON.parse(localStorage.getItem('moora_printer_test_status') || '{}'); } catch { return {}; } })();
  const tests = Object.entries(printer).map(([name, r]) => `${name}: ${r?.ok ? 'berhasil' : 'gagal'}`).join(', ');
  const rows = [
    ['Perangkat', `${NAMES[getPlatform()] ?? getPlatform()}${isNative() ? ', aplikasi terpasang' : ''}`],
    ['Kode perangkat', localStorage.getItem('moora_device_code') ?? 'Dibuat saat transaksi pertama'],
    ['Internet', online ? 'Tersambung' : 'Terputus'],
    ['Menunggu dikirim', `${pending} perubahan`],
    ['Terakhir terkirim', lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('id-ID') : 'Belum ada'],
    ['Tes printer', tests || 'Belum pernah'],
    ['Mesin peramban', navigator.userAgent],
  ];
  return (
    <dl className="divide-y text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-[160px_1fr]"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>
      ))}
    </dl>
  );
}
