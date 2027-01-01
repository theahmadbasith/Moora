import { useState } from 'react';
import { SelectBox } from '@/components/ui/select-box';
import { deviceCode, QUEUE_LETTERS, setQueueLetter } from '@/lib/device-code';
import { getPlatform, isNative } from '@/lib/native';
import { useSync } from '@/data/sync';

const NAMES: Record<string, string> = {
  android: 'Android',
  ios: 'iOS',
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
  web: 'Browser',
};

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
  const rows = [
    [
      'Perangkat',
      `${NAMES[getPlatform()] ?? getPlatform()}${isNative() ? ', aplikasi terpasang' : ''}`,
    ],
    ['Kode perangkat', code],
    ['Internet', online ? 'Tersambung' : 'Terputus'],
    ['Menunggu dikirim', `${pending} perubahan`],
    [
      'Terakhir terkirim',
      lastSyncedAt
        ? new Date(lastSyncedAt).toLocaleString('id-ID')
        : 'Belum ada',
    ],
    ['Tes printer', tests || 'Belum pernah'],
    ['Mesin peramban', navigator.userAgent],
  ];
  return (
    <>
      <label className="flex items-center gap-4 py-3 text-sm">
        <span className="flex-1 font-medium">
          Huruf nomor antrian
          <span className="block font-normal text-muted-foreground">
            Bila satu outlet memakai beberapa tablet, pilih huruf yang berbeda
            di tiap tablet.
          </span>
        </span>
        <SelectBox
          label="Huruf nomor antrian"
          value={code[0]}
          onChange={(value) => {
            setQueueLetter(value);
            setCode(deviceCode());
          }}
          options={QUEUE_LETTERS.map((l) => ({ value: l, label: l }))}
        />
      </label>
      <dl className="divide-y border-t text-sm">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-2.5 sm:grid-cols-[160px_1fr]"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
