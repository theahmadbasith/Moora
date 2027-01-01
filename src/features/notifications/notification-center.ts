import type { NoticeKind } from '@/lib/notify';

/** Riwayat kabar di perangkat ini. Tidak disimpan di server karena tiap perangkat punya tugas berbeda. */
export interface AppNotification {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  url?: string;
  /** Kabar tentang hal yang sama menggantikan kabar sebelumnya. */
  tag?: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationSettings {
  sound: boolean;
  vibration: boolean;
  /** Keras lemahnya suara, 0 sampai 1. */
  volume: number;
  /** Ulangi suara sampai pesanan web dibuka. */
  repeat: boolean;
  /** Jenis yang dimatikan. */
  muted: NoticeKind[];
}

const KEY = 'moora_notification_history';
const SETTINGS_KEY = 'moora_notification_settings';
const MAX_ITEMS = 100;
const DEFAULTS: NotificationSettings = {
  sound: true,
  vibration: true,
  volume: 1,
  repeat: false,
  muted: [],
};

/** Satu sumber perubahan untuk semua tampilan yang menunjukkan kabar. */
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let items: AppNotification[] = (() => {
  const saved = read<AppNotification[]>(KEY, []);
  return Array.isArray(saved)
    ? saved.map((item) => ({
        ...item,
        kind: item.kind ?? 'sistem',
        read: item.read === true,
      }))
    : [];
})();
let settings: NotificationSettings = (() => {
  const saved = read<
    Partial<NotificationSettings> & {
      soundEnabled?: boolean;
      vibrationEnabled?: boolean;
    }
  >(SETTINGS_KEY, {});
  // Nama lama dari versi sebelumnya tetap dihormati.
  const { soundEnabled, vibrationEnabled, ...rest } = saved;
  return {
    ...DEFAULTS,
    ...(soundEnabled === false && { sound: false }),
    ...(vibrationEnabled === false && { vibration: false }),
    ...rest,
  };
})();

function store(next: AppNotification[]) {
  items = next.slice(0, MAX_ITEMS);
  localStorage.setItem(KEY, JSON.stringify(items));
  emit();
}

export const notificationHistory = (): AppNotification[] => items;
export const notificationSettings = (): NotificationSettings => settings;

export function saveNotificationSettings(part: Partial<NotificationSettings>) {
  settings = { ...settings, ...part };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  emit();
}

export function addNotification(
  item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>,
): AppNotification {
  const entry: AppNotification = {
    ...item,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    read: false,
  };
  store([
    entry,
    ...items.filter(
      (other) =>
        !item.tag || other.tag !== item.tag || other.kind !== item.kind,
    ),
  ]);
  return entry;
}

export const markRead = (ids?: string[]): void =>
  store(
    items.map((item) =>
      !ids || ids.includes(item.id) ? { ...item, read: true } : item,
    ),
  );
export const removeNotification = (id: string): void =>
  store(items.filter((item) => item.id !== id));
export const clearNotifications = (): void => store([]);
