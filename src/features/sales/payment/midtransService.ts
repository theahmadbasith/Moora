import { auth } from '@/lib/firebase';
import { isNative } from '@/lib/native';

interface MidtransItemDetail {
  id?: string;
  price: number;
  quantity: number;
  name: string;
  brand?: string;
  category?: string;
  merchant_name?: string;
}

interface MidtransCustomerDetail {
  first_name: string;
  last_name?: string;
  email?: string;
  phone?: string;
}

interface MidtransTransactionDetail {
  order_id: string;
  gross_amount: number;
}

export interface MidtransTransactionConfig {
  transaction_details: MidtransTransactionDetail;
  item_details?: MidtransItemDetail[];
  customer_details?: MidtransCustomerDetail;
  enabled_payments?: string[];
  [key: string]: any; // allow extra snap fields
}

export class MidtransService {
  private static readonly isProduction = import.meta.env.VITE_MIDTRANS_IS_PRODUCTION === 'true';

  static async createTransactionToken(config: MidtransTransactionConfig): Promise<string> {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) throw new Error('Silakan login ulang.');
    // Aplikasi native memanggil Midtrans sendiri. Browser diblokir CORS, jadi web memakai perantara.
    if (isNative()) {
      const { invoke } = await import('@tauri-apps/api/core');
      return invoke<string>('create_snap_token', {
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID, idToken, production: this.isProduction, order: config,
      }).catch(e => { throw new Error(String(e)); });
    }
    const response = await fetch('/api/midtrans-snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ production: this.isProduction, order: config }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => { throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet.'); });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.token) throw new Error(data?.error ?? 'Server sedang bermasalah. Coba lagi.');
    return data.token;
  }

  /**
   * Menyuntikkan script Snap Midtrans ke dalam document DOM
   */
  static async loadSnapScript(): Promise<void> {
    const clientKey = import.meta.env.VITE_MIDTRANS_CLIENT_KEY;

    if (!clientKey) {
      console.warn('Midtrans Client Key tidak ditemukan di environment variables.');
      return;
    }

    const scriptId = 'midtrans-snap-script';
    if (document.getElementById(scriptId)) return; // Script sudah dimuat

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = this.isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js';
    script.setAttribute('data-client-key', clientKey);

    document.head.appendChild(script);

    return new Promise((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Gagal memuat script Midtrans Snap'));
    });
  }
}
