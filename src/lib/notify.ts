/** Notifikasi perangkat: kode native di Android, Tauri di Windows, dan browser di web. */
import { callNative, hasNativeBridge } from './native-bridge';
import { isTauri } from './native';

const plugin = () => import('@tauri-apps/plugin-notification');

export type NoticeKind = 'pesanan' | 'siap' | 'dapur' | 'pelayan' | 'sistem';
export type PermissionState =
  'diizinkan' | 'belum' | 'ditolak' | 'tidak-didukung';
export interface DeviceNotice {
  title: string;
  body: string;
  url: string;
  tag: string;
  kind: NoticeKind;
}

/** Saluran Android yang dipakai tiap jenis. */
const CHANNEL: Record<NoticeKind, string> = {
  pesanan: 'pesanan',
  siap: 'pesanan',
  dapur: 'dapur',
  pelayan: 'pelayan',
  sistem: 'sistem',
};

export async function permissionState(): Promise<PermissionState> {
  try {
    if (hasNativeBridge())
      return (await callNative<boolean>('notify.state'))
        ? 'diizinkan'
        : 'belum';
    if (isTauri())
      return (await (await plugin()).isPermissionGranted())
        ? 'diizinkan'
        : 'belum';
    if (typeof Notification === 'undefined') return 'tidak-didukung';
    return Notification.permission === 'granted'
      ? 'diizinkan'
      : Notification.permission === 'denied'
        ? 'ditolak'
        : 'belum';
  } catch (e) {
    console.warn('[notifikasi]', e);
    return 'tidak-didukung';
  }
}

export async function askPermission(): Promise<boolean> {
  try {
    if (hasNativeBridge())
      return await callNative<boolean>('notify.ask', {}, 0);
    if (isTauri()) {
      const { isPermissionGranted, requestPermission } = await plugin();
      return (
        (await isPermissionGranted()) ||
        (await requestPermission()) === 'granted'
      );
    }
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'default')
      return (await Notification.requestPermission()) === 'granted';
    return Notification.permission === 'granted';
  } catch (e) {
    console.warn('[notifikasi]', e);
    return false;
  }
}

/** Membuka halaman izin sistem. Hanya Android yang menyediakannya untuk aplikasi. */
export const openNotificationSettings = (): Promise<unknown> =>
  callNative('notify.settings');

/**
 * Menampilkan notifikasi sistem. `force` dipakai tombol uji supaya tetap muncul saat layar terbuka;
 * selain itu layar yang terlihat cukup memakai kabar di dalam aplikasi.
 */
export async function notify(
  notice: DeviceNotice,
  force = false,
): Promise<boolean> {
  const visible = document.visibilityState === 'visible';
  try {
    if (visible && !force) return false;
    if (hasNativeBridge())
      return await callNative<boolean>('notify.show', {
        ...notice,
        kind: CHANNEL[notice.kind],
      });
    if (isTauri()) {
      const { isPermissionGranted, sendNotification } = await plugin();
      if (!(await isPermissionGranted())) return false;
      sendNotification({ title: notice.title, body: notice.body });
      return true;
    }
    if (
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    )
      return false;
    const shown = new Notification(notice.title, {
      body: notice.body,
      icon: '/icon-192.png',
      tag: notice.tag,
    });
    shown.onclick = () => {
      window.focus();
      shown.close();
      (
        window as unknown as { __mooraOpen?: (url: string) => void }
      ).__mooraOpen?.(notice.url);
    };
    return true;
  } catch (e) {
    console.warn('[notifikasi]', e);
    return false;
  }
}
