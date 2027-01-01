import { useEffect, useState } from 'react';
import { Bell, CheckCheck, Trash2, Volume2, VolumeX, Vibrate, VibrateOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useNavigate } from 'react-router-dom';
import {
  getNotificationHistory,
  markAllNotificationsRead,
  clearNotificationHistory,
  getNotificationSettings,
  saveNotificationSettings,
  type AppNotification,
  type NotificationSettings,
} from './notification-center';

export default function NotificationCenter() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AppNotification[]>(() => getNotificationHistory());
  const [settings, setSettings] = useState<NotificationSettings>(() => getNotificationSettings());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const refresh = () => setItems(getNotificationHistory());
    const refreshSettings = () => setSettings(getNotificationSettings());
    window.addEventListener('notification-history-changed', refresh);
    window.addEventListener('notification-settings-changed', refreshSettings as any);
    return () => {
      window.removeEventListener('notification-history-changed', refresh);
      window.removeEventListener('notification-settings-changed', refreshSettings as any);
    };
  }, []);

  const unread = items.filter(i => !i.read).length;

  const toggleSound = () => {
    const next = { ...settings, soundEnabled: !settings.soundEnabled };
    setSettings(next);
    saveNotificationSettings(next);
  };

  const toggleVibrate = () => {
    const next = { ...settings, vibrationEnabled: !settings.vibrationEnabled };
    setSettings(next);
    saveNotificationSettings(next);
  };

  const onOpenChange = (v: boolean) => {
    setOpen(v);
    if (v && unread > 0) {
      markAllNotificationsRead();
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-xl h-10 w-10 border border-transparent hover:bg-accent/50" aria-label="Notifikasi">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold">Notifikasi</p>
            <p className="text-[10px] text-muted-foreground">Riwayat & pengaturan notifikasi</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleSound} title={settings.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}>
              {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleVibrate} title={settings.vibrationEnabled ? 'Matikan getar' : 'Nyalakan getar'}>
              {settings.vibrationEnabled ? <Vibrate className="w-4 h-4" /> : <VibrateOff className="w-4 h-4 text-muted-foreground" />}
            </Button>
          </div>
        </div>

        <ScrollArea className="max-h-[320px]">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">Belum ada notifikasi.</div>
          ) : (
            <div className="divide-y divide-border/50">
              {items.map((n) => (
                <button
                  key={n.id}
                  className={`w-full text-left px-4 py-3 hover:bg-accent/40 transition-colors ${!n.read ? 'bg-primary/5' : ''}`}
                  onClick={() => {
                    if (n.url) {
                      setOpen(false);
                      navigate(n.url);
                    }
                  }}
                >
                  <p className="text-xs font-bold text-foreground line-clamp-1">{n.title}</p>
                  <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{n.body}</p>
                  <p className="text-[10px] text-muted-foreground/70 mt-1">{new Date(n.createdAt).toLocaleString('id-ID')}</p>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>

        {items.length > 0 && (
          <div className="px-3 py-2 border-t flex items-center justify-between gap-2 bg-muted/20">
            <Button variant="ghost" size="sm" className="h-8 text-[11px] gap-1" onClick={() => markAllNotificationsRead()}>
              <CheckCheck className="w-3.5 h-3.5" /> Tandai dibaca
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[11px] gap-1 text-destructive hover:text-destructive" onClick={() => clearNotificationHistory()}>
              <Trash2 className="w-3.5 h-3.5" /> Hapus
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
