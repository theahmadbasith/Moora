/**
 * Pengirim cadangan kabar pelanggan self order, dipakai bila server SelfMoora tidak bisa dihubungi.
 * Tidak butuh login: yang dikirim hanya nomor pesanan, dan tahapnya dibaca ulang dari database.
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { NoticeError, tellCustomer } from '../server/customer-notice.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function database(): Firestore {
  if (!getApps().length) {
    const key = process.env.FIREBASE_SERVICE_ACCOUNT;
    // 503 membuat aplikasi mencoba lagi nanti, bukan menganggap kabarnya ditolak.
    if (!key) throw new NoticeError(503, 'Pengirim cadangan belum diatur.');
    initializeApp({ credential: cert(JSON.parse(key)) });
  }
  return getFirestore();
}

function orderId(body: unknown): string {
  let data = body as { id?: unknown } | null;
  try {
    if (typeof body === 'string') data = JSON.parse(body);
  } catch {
    data = null;
  }
  const id = String(data?.id ?? '').toLowerCase();
  if (!UUID.test(id)) throw new NoticeError(400, 'Nomor pesanan tidak valid.');
  return id;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  // Aplikasi Android dan Windows memanggilnya dari alamat yang berbeda.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).json({ ok: true });
  if (req.method !== 'POST')
    return res.status(405).json({ error: 'Metode tidak didukung.' });
  try {
    const id = orderId(req.body);
    return res.status(200).json(await tellCustomer(database(), id));
  } catch (e) {
    if (e instanceof NoticeError)
      return res.status(e.status).json({ error: e.message });
    console.error('[ready]', (e as Error).message);
    return res
      .status(500)
      .json({ error: 'Server sedang bermasalah. Coba lagi.' });
  }
}
