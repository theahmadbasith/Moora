import { auth } from '@/lib/firebase';
import { isNative } from '@/lib/native';

const production = import.meta.env.VITE_MIDTRANS_IS_PRODUCTION === 'true';

/** Pilihan pembayaran yang ditampilkan Midtrans untuk tiap jenis. Tanpa daftar, semuanya tampil. */
const CHOICES: Record<string, string[]> = {
  qris: ['other_qris'],
  transfer: [
    'bca_va',
    'bni_va',
    'bri_va',
    'echannel',
    'permata_va',
    'cimb_va',
    'other_va',
  ],
  'e-wallet': ['gopay', 'shopeepay', 'other_qris'],
};

export async function createSnapToken({
  category,
  amount,
  customerName,
}: {
  category: string;
  amount: number;
  customerName?: string;
}): Promise<string> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Silakan login ulang.');
  const order = {
    transaction_details: {
      order_id: `MOORA-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      gross_amount: Math.round(amount),
    },
    item_details: [
      {
        id: 'total',
        name: 'Total belanja',
        price: Math.round(amount),
        quantity: 1,
      },
    ],
    customer_details: { first_name: customerName?.trim() || 'Pelanggan' },
    ...(CHOICES[category] ? { enabled_payments: CHOICES[category] } : {}),
  };
  // Aplikasi native memanggil Midtrans sendiri. Browser diblokir CORS, jadi web memakai perantara.
  if (isNative()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('create_snap_token', {
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      idToken,
      production,
      order,
    }).catch((e) => {
      throw new Error(String(e));
    });
  }
  const response = await fetch('/api/midtrans-snap', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ production, order }),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new Error(
      'Tidak bisa terhubung ke server. Periksa koneksi internet.',
    );
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.token)
    throw new Error(data?.error ?? 'Server sedang bermasalah. Coba lagi.');
  return data.token;
}

let loading: Promise<void> | null = null;
function loadSnap(): Promise<void> {
  if (window.snap) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const key = import.meta.env.VITE_MIDTRANS_CLIENT_KEY;
    if (!key) {
      reject(new Error('Client key Midtrans belum diatur di aplikasi ini.'));
      return;
    }
    const script = document.createElement('script');
    script.src = `https://app.${production ? '' : 'sandbox.'}midtrans.com/snap/snap.js`;
    script.setAttribute('data-client-key', key);
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(
        new Error('Halaman Midtrans gagal dimuat. Periksa koneksi internet.'),
      );
    };
    document.head.appendChild(script);
  }).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** Selesai saat halaman Midtrans tertutup. `paid` hanya bila Midtrans menyatakan lunas. */
export async function openSnap(
  token: string,
): Promise<'paid' | 'pending' | 'failed'> {
  await loadSnap();
  return new Promise((resolve) =>
    window.snap!.pay(token, {
      onSuccess: () => resolve('paid'),
      onPending: () => resolve('pending'),
      onError: () => resolve('failed'),
      onClose: () => resolve('pending'),
    }),
  );
}
