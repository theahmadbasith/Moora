/** Notifikasi perangkat: lewat Tauri di Android dan Windows, lewat browser di web. Muncul selama aplikasi berjalan. */
import { isTauri } from './native';

const plugin = () => import('@tauri-apps/plugin-notification');

export async function askPermission(): Promise<boolean> {
  try {
    if (isTauri()) {
      const { isPermissionGranted, requestPermission } = await plugin();
      return (await isPermissionGranted()) || (await requestPermission()) === 'granted';
    }
    if (typeof Notification === 'undefined') return false;
    return Notification.permission === 'granted' || (Notification.permission === 'default' && (await Notification.requestPermission()) === 'granted');
  } catch (e) { console.warn('[notifikasi]', e); return false; }
}

export async function notify(title: string, body: string): Promise<void> {
  try {
    if (isTauri()) {
      const { isPermissionGranted, sendNotification } = await plugin();
      if (await isPermissionGranted()) sendNotification({ title, body });
      return;
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    new Notification(title, { body, icon: '/icon-192.png' });
  } catch (e) { console.warn('[notifikasi]', e); }
}
