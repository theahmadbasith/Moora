import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChefHat,
  CircleCheckBig,
  HandPlatter,
  Info,
  RotateCcw,
  Settings,
  ShoppingBag,
  Trash2,
  Vibrate,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SwitchRow } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { EmptyState } from '@/components/ui/surface';
import { useOutletFeatures } from '@/data/features';
import { jakartaDate } from '@/domain/dates';
import { addDays } from '@/domain/report';
import { useIsPhone } from '@/hooks/use-media';
import { hasNativeBridge } from '@/lib/native-bridge';
import {
  askPermission,
  notify,
  openNotificationSettings,
  permissionState,
  type NoticeKind,
  type PermissionState,
} from '@/lib/notify';
import { registerDevice } from '@/lib/push';
import { cn } from '@/lib/utils';
import { playSound } from './announce';
import {
  clearNotifications,
  markRead,
  removeNotification,
  saveNotificationSettings,
  type AppNotification,
} from './notification-center';
import { useNotifications, useNotificationSettings } from './use-notifications';

const KINDS: Record<
  NoticeKind,
  { label: string; note: string; icon: LucideIcon; tone: string }
> = {
  pesanan: {
    label: 'Pesanan web',
    note: 'Pelanggan memesan lewat QR',
    icon: ShoppingBag,
    tone: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  siap: {
    label: 'Pesanan siap',
    note: 'Dapur selesai memasak',
    icon: CircleCheckBig,
    tone: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  dapur: {
    label: 'Pesanan dapur',
    note: 'Ada yang harus dimasak',
    icon: ChefHat,
    tone: 'bg-orange-500/12 text-orange-700 dark:text-orange-300',
  },
  pelayan: {
    label: 'Panggilan pelayan',
    note: 'Pelanggan memanggil dari meja',
    icon: HandPlatter,
    tone: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  sistem: {
    label: 'Kabar aplikasi',
    note: 'Pemberitahuan lain',
    icon: Info,
    tone: 'bg-muted text-muted-foreground',
  },
};
type View = 'semua' | 'baru';

function ago(date: string): string {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return 'Baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  return new Date(date).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function dayName(day: string): string {
  const today = jakartaDate();
  if (day === today) return 'Hari ini';
  if (day === addDays(today, -1)) return 'Kemarin';
  return new Date(`${day}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export default function NotificationCenter() {
  const navigate = useNavigate();
  const phone = useIsPhone();
  const items = useNotifications();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<'daftar' | 'atur'>('daftar');
  const [view, setView] = useState<View>('semua');
  const unread = items.filter((item) => !item.read).length;
  const shown = view === 'baru' ? items.filter((item) => !item.read) : items;
  const days = new Map<string, AppNotification[]>();
  for (const item of shown) {
    const day = jakartaDate(item.createdAt);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  const visit = (item: AppNotification) => {
    markRead([item.id]);
    if (!item.url) return;
    setOpen(false);
    navigate(item.url);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(on) => {
        setOpen(on);
        if (on) {
          setPage('daftar');
          setView('semua');
        }
      }}
    >
      <SheetTrigger
        aria-label={
          unread ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'
        }
        className="relative grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {unread ? <BellRing className="size-5" /> : <Bell className="size-5" />}
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-background">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </SheetTrigger>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        hideClose
        className={cn(
          'flex flex-col gap-0 p-0',
          phone ? 'h-[86dvh]' : 'w-[26rem] max-w-[92vw] sm:max-w-[26rem]',
        )}
      >
        <header className="flex shrink-0 items-center gap-1 border-b py-2.5 pl-5 pr-2.5">
          <SheetTitle className="min-w-0 flex-1 truncate text-lg">
            {page === 'atur' ? 'Atur notifikasi' : 'Notifikasi'}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Kabar pesanan di perangkat ini
          </SheetDescription>
          {page === 'daftar' && unread > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Tandai semua dibaca"
              onClick={() => markRead()}
            >
              <CheckCheck />
            </Button>
          )}
          {page === 'daftar' && items.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Hapus semua notifikasi"
              onClick={clearNotifications}
            >
              <Trash2 />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'size-11',
              page === 'atur' && 'bg-primary/10 text-primary',
            )}
            aria-label="Atur notifikasi"
            aria-pressed={page === 'atur'}
            onClick={() => setPage(page === 'atur' ? 'daftar' : 'atur')}
          >
            <Settings />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="Tutup notifikasi"
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </header>

        {page === 'atur' ? (
          <NotificationSettingsPanel />
        ) : (
          <>
            {items.length > 0 && (
              <div className="shrink-0 px-4 pb-1 pt-3">
                <Segmented
                  label="Saring notifikasi"
                  fill
                  value={view}
                  options={[
                    { value: 'semua', label: 'Semua' },
                    { value: 'baru', label: 'Belum dibaca', count: unread },
                  ]}
                  onChange={setView}
                  className="shadow-none"
                />
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
              {!shown.length && (
                <EmptyState
                  icon={Bell}
                  className="mx-2 mt-4 border-0 bg-transparent"
                  title={
                    items.length ? 'Semua sudah dibaca' : 'Belum ada notifikasi'
                  }
                  note={
                    items.length
                      ? undefined
                      : 'Pesanan baru dan kabar dapur muncul di sini.'
                  }
                />
              )}
              {[...days].map(([day, rows]) => (
                <section key={day}>
                  <h3 className="px-3 pb-1 pt-4 text-[13px] font-semibold text-muted-foreground">
                    {dayName(day)}
                  </h3>
                  <ul className="space-y-1">
                    {rows.map((item) => (
                      <Row
                        key={item.id}
                        item={item}
                        onOpen={() => visit(item)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({ item, onOpen }: { item: AppNotification; onOpen: () => void }) {
  const { icon: Icon, tone } = KINDS[item.kind];
  return (
    <li
      className={cn(
        'group relative flex items-start rounded-xl',
        item.read ? 'hover:bg-accent' : 'bg-primary/[0.07] hover:bg-primary/10',
      )}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-start gap-3 p-3 text-left"
        onClick={onOpen}
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-xl',
            tone,
          )}
        >
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block text-sm leading-snug',
              item.read ? 'font-medium' : 'font-semibold',
            )}
          >
            {item.title}
            {!item.read && <span className="sr-only">, belum dibaca</span>}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted-foreground">
            {item.body}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {ago(item.createdAt)}
          </span>
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="m-1.5 size-9 shrink-0 text-muted-foreground sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
        aria-label={`Hapus notifikasi ${item.title}`}
        onClick={() => removeNotification(item.id)}
      >
        <X />
      </Button>
    </li>
  );
}

const PERMISSION: Record<PermissionState, { title: string; note: string }> = {
  diizinkan: {
    title: 'Notifikasi perangkat menyala',
    note: 'Kabar tetap muncul saat aplikasi di latar belakang.',
  },
  belum: {
    title: 'Notifikasi perangkat belum diizinkan',
    note: 'Tanpa izin ini, kabar hanya terlihat saat aplikasi dibuka.',
  },
  ditolak: {
    title: 'Notifikasi diblokir browser',
    note: 'Buka ikon gembok di samping alamat web, lalu izinkan notifikasi.',
  },
  'tidak-didukung': {
    title: 'Perangkat ini tidak mendukung notifikasi',
    note: 'Kabar tetap muncul di dalam aplikasi.',
  },
};

function NotificationSettingsPanel() {
  const settings = useNotificationSettings();
  const { kitchen, selfOrder } = useOutletFeatures();
  const [state, setState] = useState<PermissionState | null>(null);
  const [testing, setTesting] = useState(false);
  const refresh = () => void permissionState().then(setState);

  // Izin bisa berubah di pengaturan sistem, jadi diperiksa lagi setiap kali halaman dilihat kembali.
  useEffect(() => {
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const allow = async () => {
    const granted = await askPermission();
    if (granted) void registerDevice();
    else if (hasNativeBridge()) void openNotificationSettings();
    refresh();
  };
  const test = async () => {
    setTesting(true);
    playSound();
    const sent = await notify(
      {
        kind: 'sistem',
        title: 'Notifikasi berfungsi',
        body: 'Kabar pesanan akan muncul seperti ini.',
        url: '/admin',
        tag: 'uji',
      },
      true,
    );
    setTesting(false);
    if (sent) toast.success('Notifikasi uji dikirim.');
    else
      toast.error('Notifikasi belum bisa muncul.', {
        description: 'Izinkan notifikasi untuk Moora POS dulu.',
      });
    refresh();
  };
  const kinds = (Object.keys(KINDS) as NoticeKind[]).filter((kind) =>
    kind === 'pesanan' || kind === 'pelayan'
      ? selfOrder
      : kind === 'dapur' || kind === 'siap'
        ? kitchen
        : true,
  );
  const toggleKind = (kind: NoticeKind, on: boolean) =>
    saveNotificationSettings({
      muted: on
        ? settings.muted.filter((other) => other !== kind)
        : [...settings.muted, kind],
    });
  const allowed = state === 'diizinkan';

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
      {state && (
        <section
          className={cn(
            'rounded-2xl p-4',
            allowed ? 'bg-emerald-500/10' : 'bg-amber-500/15',
          )}
        >
          <div className="flex gap-3">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-9 shrink-0 place-items-center rounded-xl text-white',
                allowed ? 'bg-emerald-600' : 'bg-amber-600',
              )}
            >
              {allowed ? (
                <Check className="size-5" />
              ) : (
                <Bell className="size-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">
                {PERMISSION[state].title}
              </h3>
              <p className="text-sm text-muted-foreground">
                {PERMISSION[state].note}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {state === 'belum' && (
              <Button className="h-11 flex-1" onClick={() => void allow()}>
                Izinkan notifikasi
              </Button>
            )}
            {allowed && (
              <Button
                variant="outline"
                className="h-11 flex-1"
                disabled={testing}
                onClick={() => void test()}
              >
                <BellRing />
                Kirim uji
              </Button>
            )}
            {allowed && hasNativeBridge() && (
              <Button
                variant="outline"
                className="h-11 flex-1"
                onClick={() => void openNotificationSettings()}
              >
                <Settings />
                Pengaturan HP
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Suara dan getar</h3>
        <SwitchRow
          icon={<Volume2 />}
          label="Suara"
          checked={settings.sound}
          onChange={(sound) => saveNotificationSettings({ sound })}
        />
        {settings.sound && (
          <div className="flex items-center gap-4 rounded-xl border bg-card px-4 py-3.5">
            <span className="text-sm">Volume</span>
            <Slider
              aria-label="Volume notifikasi"
              min={0.1}
              max={1}
              step={0.1}
              value={[settings.volume]}
              onValueChange={([volume]) => saveNotificationSettings({ volume })}
              onValueCommit={playSound}
            />
            <span className="w-10 text-right text-sm tabular-nums text-muted-foreground">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
        )}
        <SwitchRow
          icon={<Vibrate />}
          label="Getar"
          checked={settings.vibration}
          onChange={(vibration) => saveNotificationSettings({ vibration })}
        />
        {selfOrder && (
          <SwitchRow
            icon={<RotateCcw />}
            label="Ulangi sampai dibuka"
            note="Pesanan web berbunyi lagi tiap 12 detik selama belum dibaca."
            checked={settings.repeat}
            onChange={(repeat) => saveNotificationSettings({ repeat })}
          />
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Kabar yang diterima</h3>
        {kinds.map((kind) => {
          const { icon: Icon, label, note } = KINDS[kind];
          return (
            <SwitchRow
              key={kind}
              icon={<Icon />}
              label={label}
              note={note}
              checked={!settings.muted.includes(kind)}
              onChange={(on) => toggleKind(kind, on)}
            />
          );
        })}
      </section>
    </div>
  );
}
