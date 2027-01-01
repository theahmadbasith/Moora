import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { callNative, hasNativeBridge } from './native-bridge';
import { isTauri } from './native';
import { app, auth, db } from './firebase';

/**
 * Kabar pesanan walau aplikasi ditutup. Perangkat mendaftarkan alamat FCM-nya, lalu server self order
 * yang memutuskan siapa yang dikabari. Windows tidak memakainya karena aplikasinya tetap berjalan di latar.
 */
const DEVICE_KEY = 'moora_perangkat';
const VAPID_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

function deviceId(): string {
  const saved = localStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

async function webToken(): Promise<string> {
  if (
    !VAPID_KEY ||
    !('serviceWorker' in navigator) ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  )
    return '';
  const { getMessaging, getToken, isSupported } =
    await import('firebase/messaging');
  if (!(await isSupported())) return '';
  const serviceWorkerRegistration =
    await navigator.serviceWorker.register('/kabar-sw.js');
  await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration,
  });
}

export const pushSupported = (): boolean =>
  hasNativeBridge() ||
  (!isTauri() && !!VAPID_KEY && 'serviceWorker' in navigator);

/** Mendaftarkan perangkat ini untuk akun yang sedang login. Aman dipanggil berkali-kali. */
export async function registerDevice(): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !pushSupported()) return false;
  try {
    const token = hasNativeBridge()
      ? await callNative<string>('push.token')
      : await webToken();
    if (!token) return false;
    await setDoc(doc(db, 'devices', deviceId()), {
      uid,
      token,
      platform: hasNativeBridge() ? 'android' : 'web',
      updated_at: new Date().toISOString(),
    });
    return true;
  } catch (e) {
    console.warn('[kabar] perangkat belum terdaftar:', (e as Error).message);
    return false;
  }
}

/** Dipanggil sebelum keluar. Dibatasi waktunya supaya logout saat offline tidak menggantung. */
export async function forgetDevice(): Promise<void> {
  const id = localStorage.getItem(DEVICE_KEY);
  if (!id || !auth.currentUser) return;
  const limit = new Promise<void>((done) => {
    setTimeout(done, 2000);
  });
  await Promise.race([
    deleteDoc(doc(db, 'devices', id)).catch(() => undefined),
    limit,
  ]);
}
