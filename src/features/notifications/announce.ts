import { toast } from 'sonner';
import { hapticVibrate } from '@/lib/native';
import { notify, type DeviceNotice } from '@/lib/notify';
import {
  addNotification,
  notificationHistory,
  notificationSettings,
} from './notification-center';

const REPEAT_EVERY = 12_000;
/** Berhenti sendiri setelah beberapa menit supaya perangkat yang ditinggal tidak berbunyi terus. */
const REPEAT_LIMIT = 15;
let player: HTMLAudioElement | null = null;
let repeating: ReturnType<typeof setInterval> | undefined;

export function playSound(): void {
  const { sound, volume } = notificationSettings();
  if (!sound || volume <= 0) return;
  player ??= new Audio('/ding.mp3');
  player.volume = volume;
  player.currentTime = 0;
  // Browser menolak suara sebelum halaman disentuh; kabarnya tetap terlihat.
  void player.play().catch(() => undefined);
}

function repeatUntilRead(id: string) {
  clearInterval(repeating);
  let count = 0;
  repeating = setInterval(() => {
    const waiting = notificationHistory().some(
      (item) => item.id === id && !item.read,
    );
    if (!waiting || ++count > REPEAT_LIMIT || !notificationSettings().repeat)
      return clearInterval(repeating);
    playSound();
  }, REPEAT_EVERY);
}

/** Satu kabar untuk semua tempat: riwayat, pesan di layar, suara, getar, dan notifikasi sistem. */
export function announce(
  notice: DeviceNotice,
  open: (url: string) => void,
): void {
  const { muted, vibration, repeat } = notificationSettings();
  if (muted.includes(notice.kind)) return;
  const entry = addNotification(notice);
  playSound();
  if (vibration) void hapticVibrate(400);
  if (repeat && notice.kind === 'pesanan') repeatUntilRead(entry.id);
  toast.info(notice.title, {
    id: notice.tag,
    description: notice.body,
    duration: 8000,
    action: { label: 'Buka', onClick: () => open(notice.url) },
  });
  void notify(notice);
}
