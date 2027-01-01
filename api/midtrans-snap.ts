/**
 * Perantara Midtrans untuk versi web, karena Midtrans menolak panggilan langsung dari browser.
 * Aplikasi Android dan desktop tidak memakainya (lihat src-tauri/src/midtrans.rs).
 *
 * Tidak menyimpan rahasia: kunci server dibaca dari Firestore memakai token kasir yang login,
 * jadi hak aksesnya diperiksa oleh firestore.rules.
 */
class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function serverKey(authorization: string): Promise<string> {
  const project = process.env.VITE_FIREBASE_PROJECT_ID;
  if (!project)
    throw new ApiError(500, 'VITE_FIREBASE_PROJECT_ID belum diatur di server.');
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/private/midtrans`,
    {
      headers: { Authorization: authorization },
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => {
    throw new ApiError(502, 'Firebase tidak bisa dihubungi. Coba lagi.');
  });
  if (response.status === 401)
    throw new ApiError(401, 'Sesi berakhir. Silakan login ulang.');
  if (response.status === 403)
    throw new ApiError(403, 'Akun ini tidak boleh memproses pembayaran.');
  const key = response.ok
    ? (await response.json()).fields?.server_key?.stringValue
    : '';
  if (!key)
    throw new ApiError(
      409,
      'Midtrans belum diatur. Admin mengisinya di Pengaturan > Metode Pembayaran.',
    );
  return key;
}

async function createToken(req: any): Promise<string> {
  const authorization = String(req.headers?.authorization ?? '');
  if (!/^Bearer .+/.test(authorization))
    throw new ApiError(401, 'Silakan login ulang.');
  let body: any;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    /* ditolak di bawah */
  }
  const { order, production } = body ?? {};
  const amount = order?.transaction_details?.gross_amount;
  if (
    !order?.transaction_details?.order_id ||
    !Number.isInteger(amount) ||
    amount <= 0
  ) {
    throw new ApiError(400, 'Data pembayaran tidak lengkap.');
  }
  const key = await serverKey(authorization);
  const response = await fetch(
    `https://app.${production === true ? '' : 'sandbox.'}midtrans.com/snap/v1/transactions`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
      },
      body: JSON.stringify(order),
      signal: AbortSignal.timeout(15_000),
    },
  ).catch(() => {
    throw new ApiError(502, 'Midtrans tidak bisa dihubungi. Coba lagi.');
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token)
    throw new ApiError(
      502,
      data.error_messages?.[0] ?? 'Midtrans menolak pembayaran.',
    );
  return data.token;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST')
    return res.status(405).json({ error: 'Method not allowed' });
  try {
    return res.status(200).json({ token: await createToken(req) });
  } catch (e) {
    if (e instanceof ApiError)
      return res.status(e.status).json({ error: e.message });
    console.error('[midtrans-snap]', e);
    return res
      .status(500)
      .json({ error: 'Server sedang bermasalah. Coba lagi.' });
  }
}
