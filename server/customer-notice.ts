import {
  FieldValue,
  type DocumentData,
  type Firestore,
} from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { noticeFor, type NoticeStage } from './notice.js';

/**
 * Pengirim cadangan kabar pelanggan. Dipakai Moora POS saat server SelfMoora tidak bisa dihubungi.
 * Isinya sama dengan server/customer-notice.ts dan shared/notice.ts di SelfMoora; keduanya menandai kabar yang sudah
 * terkirim di `self_order_private`, jadi tidak pernah ganda. Ubah kedua repo bersama-sama.
 */
export class NoticeError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Alamat perangkat yang sudah tidak berlaku. */
const GONE = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);
/** Sama dengan placeOf di SelfMoora: tanpa nama meja berarti pesanan diambil sendiri. */
const hasTable = (raw: unknown): boolean => {
  const text = String(raw ?? '').trim();
  return !!text && !/^(bawa pulang|take ?away|makan di tempat)$/i.test(text);
};

const PRIVATE = (id: string) => `self_order_private/${id}`;
/** Pelanggan bisa memantau dari ponsel dan tablet. Lebih dari ini tidak wajar untuk satu pesanan. */
const MAX_DEVICES = 5;
/** Kabar yang terlambat lebih lama dari ini sudah tidak berguna bagi pelanggan. */
const TTL_SECONDS: Record<NoticeStage, string> = {
  lunas: '900',
  dimasak: '900',
  siap: '3600',
  batal: '3600',
};

export interface NoticeResult {
  sent: boolean;
  stage: NoticeStage | null;
  /** Kabarnya belum sampai karena gangguan sementara, jadi pemanggil boleh mencoba lagi. */
  retry: boolean;
}

const tokensOf = (secret: DocumentData | undefined): string[] => [
  ...new Set(
    [...(Array.isArray(secret?.tokens) ? secret.tokens : []), secret?.token]
      .filter((token): token is string => typeof token === 'string' && !!token)
      .slice(0, MAX_DEVICES),
  ),
];

/**
 * Mengabari semua perangkat pelanggan tentang tahap pesanan saat ini. Tahapnya dibaca dari database, bukan dari
 * pemanggil, dan tiap tahap hanya dikirim sekali walau kasir, dapur, dan halaman pelanggan memintanya bersamaan.
 */
export async function tellCustomer(
  db: Firestore,
  id: string,
): Promise<NoticeResult> {
  const order = (await db.doc(`transactions/${id}`).get()).data();
  if (!order || order.source !== 'self_order')
    throw new NoticeError(404, 'Pesanan tidak ditemukan.');
  const outlet = await db.doc(`outlets/${order.outlet_id}`).get();
  const notice = noticeFor({
    status: order.status,
    kitchenStatus: order.kitchen_status,
    queue: order.queue_number ?? order.receipt_number,
    pickup:
      outlet.get('delivery_mode') === 'ambil' || !hasTable(order.table_number),
  });
  if (!notice) return { sent: false, stage: null, retry: false };
  const { stage } = notice;

  const ref = db.doc(PRIVATE(id));
  const tokens = await db.runTransaction(async (tx) => {
    const secret = (await tx.get(ref)).data();
    if (secret?.told?.[stage]) return [];
    const list = tokensOf(secret);
    if (list.length)
      tx.set(
        ref,
        { told: { [stage]: new Date().toISOString() } },
        { merge: true },
      );
    return list;
  });
  if (!tokens.length) return { sent: false, stage, retry: false };

  const release = () =>
    ref.update({ [`told.${stage}`]: FieldValue.delete() }).catch(() => null);
  try {
    const result = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        title: notice.title,
        body: notice.body,
        stage,
        url: '/?view=tracking',
        tag: id,
      },
      webpush: { headers: { Urgency: 'high', TTL: TTL_SECONDS[stage] } },
    });
    const gone = tokens.filter((_, index) =>
      GONE.has(result.responses[index].error?.code ?? ''),
    );
    if (gone.length)
      await ref.update({ tokens: FieldValue.arrayRemove(...gone) });
    const sent = result.successCount > 0;
    const retry = !sent && gone.length < tokens.length;
    if (retry) await release();
    return { sent, stage, retry };
  } catch (e) {
    console.error('[kabar pelanggan]', (e as Error).message);
    await release();
    return { sent: false, stage, retry: true };
  }
}
