import { TAKEAWAY } from './tables';

/**
 * meja: kafe dengan nomor meja tetap, QR bisa per meja.
 * antrian: kafe dengan meja dan kursi yang berpindah, pesanan dipanggil dengan nomor antrian.
 * kasir: gerai yang hanya menjual lewat kasir, tanpa self order.
 */
export type ServiceMode = 'meja' | 'antrian' | 'kasir';
export const DINE_IN = 'Makan di Tempat';
export const SERVICE_MODES: { id: ServiceMode; name: string; note: string }[] =
  [
    {
      id: 'meja',
      name: 'Kafe dengan nomor meja',
      note: 'Meja tetap. Pelanggan bisa memesan lewat QR di tiap meja.',
    },
    {
      id: 'antrian',
      name: 'Kafe tanpa nomor meja',
      note: 'Meja dan kursi berpindah. Pesanan dipanggil dengan nomor antrian, self order memakai satu QR outlet.',
    },
    {
      id: 'kasir',
      name: 'Kasir saja',
      note: 'Gerai atau gerobak. Semua pesanan lewat kasir di tablet.',
    },
  ];

/** Outlet lama belum punya mode: dianggap memakai meja bila sudah mengatur meja atau self order. */
export function serviceMode(
  outlet?: {
    serviceMode?: string;
    tables?: string[];
    selfOrderEnabled?: boolean;
  } | null,
): ServiceMode {
  if (SERVICE_MODES.some((m) => m.id === outlet?.serviceMode))
    return outlet!.serviceMode as ServiceMode;
  return outlet?.tables?.length || outlet?.selfOrderEnabled ? 'meja' : 'kasir';
}
export const canSelfOrder = (mode: ServiceMode) => mode !== 'kasir';

/** Tempat yang harus dipilih sebelum pesanan disimpan. */
export const placeMissing = (mode: ServiceMode, table: string) =>
  mode === 'meja' && table !== TAKEAWAY && (!table.trim() || table === DINE_IN);

/** Nomor panggil dari nomor struk: PST-270101-A7F3-0042 menjadi A42. Huruf depan membedakan perangkat. */
export function queueNumber(receipt: string): string {
  const parts = receipt.split('-');
  const sequence = Number(parts.at(-1));
  return Number.isInteger(sequence)
    ? `${parts.at(-2)?.[0] ?? 'A'}${sequence}`
    : parts.slice(-1)[0];
}
