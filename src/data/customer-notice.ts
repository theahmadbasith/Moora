/**
 * Meminta server self order mengabari pelanggan. Aplikasi tidak memegang kunci pengirim notifikasi, jadi yang dikirim
 * hanya nomor pesanannya. Permintaan disimpan di perangkat dan diulang sampai berhasil, termasuk setelah offline.
 */
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { toast } from 'sonner';
import { selfOrderUrl } from '@/domain/tables';
import { db } from '@/lib/firebase';
import { isTauri } from '@/lib/native';
import { hasNativeBridge } from '@/lib/native-bridge';

const KEY = 'moora_kabar_pelanggan';
/** Jeda sebelum percobaan berikutnya. Setelah yang terakhir kabarnya dianggap basi. */
const WAITS = [3_000, 8_000, 20_000, 60_000, 180_000, 600_000];
const TIMEOUT_MS = 15_000;

interface Waiting {
  id: string;
  stage: string;
  tries: number;
  next: number;
}
interface Answer {
  sent: boolean;
  stage: string | null;
  retry: boolean;
}

function read(): Waiting[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
const write = (list: Waiting[]) =>
  list.length
    ? localStorage.setItem(KEY, JSON.stringify(list))
    : localStorage.removeItem(KEY);

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let senders: string[] | null = null;

/** Alamat Moora versi web. Di browser alamatnya sudah diketahui, di aplikasi diambil dari pengaturan build. */
const webAddress = (): string =>
  import.meta.env.VITE_APP_URL ||
  (isTauri() || hasNativeBridge() ? '' : window.location.origin);

/**
 * Server self order dipakai lebih dulu, lalu server Moora sebagai cadangan. Keduanya mencatat kabar yang sudah
 * terkirim di dokumen yang sama, jadi pelanggan tidak pernah menerima kabar ganda.
 */
async function addresses(): Promise<string[]> {
  if (senders) return senders;
  const store = (
    await getDocs(query(collection(db, 'store_settings'), limit(1)))
  ).docs[0]?.data();
  senders = [
    ...new Set(
      [selfOrderUrl(store?.customer_url, ''), webAddress()]
        .filter((base) => /^https?:\/\//.test(base))
        .map((base) => new URL('/api/ready', base).toString()),
    ),
  ];
  return senders;
}

/** selesai: tidak perlu diulang. tunggu: servernya sehat, tetapi datanya belum sampai. gagal: coba pengirim lain. */
type Outcome = 'selesai' | 'tunggu' | 'gagal';

async function ask(url: string, { id, stage }: Waiting): Promise<Outcome> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const answer = (await response.json()) as Partial<Answer> & {
    error?: unknown;
  };
  if (!response.ok)
    // Penolakan dari fungsinya sendiri berbentuk { error: tulisan }. Selain itu berarti servernya belum terpasang.
    return response.status < 500 && typeof answer.error === 'string'
      ? 'selesai'
      : 'gagal';
  if (answer.retry) return 'gagal';
  // Perubahan status dari perangkat ini mungkin belum sampai ke server, jadi server masih melihat tahap lama.
  return answer.stage === stage ? 'selesai' : 'tunggu';
}

/** True berarti sudah selesai dan tidak perlu diulang. */
async function deliver(item: Waiting): Promise<boolean> {
  for (const url of await addresses()) {
    const outcome = await ask(url, item).catch((): Outcome => 'gagal');
    if (outcome !== 'gagal') return outcome === 'selesai';
  }
  // Alamat self order bisa baru diganti admin, jadi dibaca ulang pada percobaan berikutnya.
  senders = null;
  return false;
}

/** Kabar yang wajib sampai. Bila semua pengirim gagal, kasir diminta memanggil sendiri. */
const MUST_KNOW: Record<string, string> = {
  siap: 'Pesanan web sudah siap, tetapi notifikasinya gagal terkirim.',
  batal: 'Pesanan web dibatalkan, tetapi notifikasinya gagal terkirim.',
};
function giveUp({ stage }: Waiting) {
  if (MUST_KNOW[stage])
    toast.warning(MUST_KNOW[stage], {
      description: 'Panggil nomor antrian pelanggannya langsung.',
      duration: 15_000,
    });
}

function schedule() {
  clearTimeout(timer);
  const list = read();
  if (!list.length || !navigator.onLine) return;
  const due = Math.min(...list.map((item) => item.next)) - Date.now();
  timer = setTimeout(() => void flush(), Math.max(0, due));
}

async function flush(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const due = read().filter((item) => item.next <= Date.now());
    const results = await Promise.all(
      due.map(async (item) => ({
        item,
        done: await deliver(item).catch(() => false),
      })),
    );
    const same = (a: Waiting, b: Waiting) =>
      a.id === b.id && a.stage === b.stage;
    // Daftar dibaca ulang karena pesanan lain bisa ditambahkan selama menunggu jawaban.
    write(
      read().flatMap((item) => {
        const result = results.find((r) => same(r.item, item));
        if (!result) return [item];
        if (result.done) return [];
        if (item.tries >= WAITS.length) {
          giveUp(item);
          return [];
        }
        return [
          {
            ...item,
            tries: item.tries + 1,
            next: Date.now() + WAITS[item.tries],
          },
        ];
      }),
    );
  } finally {
    running = false;
    schedule();
  }
}

/** Tahap baru menggantikan tahap lama yang belum terkirim: pelanggan hanya perlu keadaan terakhir. */
export function tellCustomer(id: string, stage: string): void {
  write([
    ...read().filter((item) => item.id !== id),
    { id, stage, tries: 0, next: Date.now() },
  ]);
  schedule();
}

/** Melanjutkan kabar yang tertunda saat aplikasi dibuka atau kembali online. */
export function startCustomerNotices(): () => void {
  schedule();
  window.addEventListener('online', schedule);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('online', schedule);
  };
}
