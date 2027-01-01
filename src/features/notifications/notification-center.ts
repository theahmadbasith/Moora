export type AppNotification = {
  id: string;
  title: string;
  body: string;
  url?: string;
  createdAt: string;
  read?: boolean;
};

const KEY = 'moora_notification_history';
const SETTINGS_KEY = 'moora_notification_settings';
const MAX_ITEMS = 50;

export type NotificationSettings = {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
};

export function getNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        soundEnabled: parsed.soundEnabled !== false,
        vibrationEnabled: parsed.vibrationEnabled !== false,
      };
    }
  } catch {}
  return { soundEnabled: true, vibrationEnabled: true };
}

export function saveNotificationSettings(settings: NotificationSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent('notification-settings-changed', { detail: settings }));
}

export function getNotificationHistory(): AppNotification[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function addNotificationHistory(item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) {
  const list = getNotificationHistory();
  const entry: AppNotification = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    read: false,
    ...item,
  };
  list.unshift(entry);
  const trimmed = list.slice(0, MAX_ITEMS);
  localStorage.setItem(KEY, JSON.stringify(trimmed));
  window.dispatchEvent(new CustomEvent('notification-history-changed'));
  return entry;
}

export function markAllNotificationsRead() {
  const list = getNotificationHistory().map(n => ({ ...n, read: true }));
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('notification-history-changed'));
}

export function clearNotificationHistory() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent('notification-history-changed'));
}
