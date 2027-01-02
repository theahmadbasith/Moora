/**
 * Meminta server self order mengabari pelanggan. Aplikasi tidak memegang kunci pengirim notifikasi, jadi yang dikirim
 * hanya nomor pesanannya. Permintaan disimpan di perangkat dan diulang sampai berhasil, termasuk setelah offline.
 */
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { selfOrderUrl } from '@/domain/tables';
import { db } from '@/lib/firebase';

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
let address: string | null = null;

async function endpoint(): Promise<string> {
  if (address) return address;
  const store = (
    await getDocs(query(collection(db, 'store_settings'), limit(1)))
  ).docs[0]?.data();
  address = new URL(
    '/api/ready',
    selfOrderUrl(store?.customer_url, ''),
  ).toString();
  return address;
}

/** True berarti sudah selesai dan tidak perlu diulang. */
async function deliver({ id, stage }: Waiting): Promise<boolean> {
  const response = await fetch(await endpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Pesanan yang tidak dikenal atau permintaan yang ditolak tidak akan berhasil bila diulang.
  if (response.status >= 400 && response.status < 500) return true;
  if (!response.ok) {
    address = null;
    return false;
  }
  const answer = (await response.json()) as Answer;
  // Perubahan status dari perangkat ini mungkin belum sampai ke server, jadi server masih melihat tahap lama.
  return !answer.retry && answer.stage === stage;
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
        if (result.done || item.tries >= WAITS.length) return [];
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
