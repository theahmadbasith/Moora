import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Maximize, Menu, Minimize, Moon, Settings2, Sun, User } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ROLE_LABEL } from '@/domain/roles';
import { usePermissions } from '@/hooks/use-permissions';
import { updateConfig, useAppConfig } from '@/lib/app-config';
import { logout } from '@/features/auth/auth';
import { useT } from '@/lib/i18n';
import OfflineSyncStatus from '@/features/settings/components/OfflineSyncStatus';
import NotificationCenter from '@/features/notifications/NotificationCenter';
import LanguageMenu from './LanguageMenu';
import OutletSwitcher from './OutletSwitcher';
import { findNavItem } from './nav';

const round = 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800';

interface Props { menuOpen: boolean; onMenu: () => void; onCustomize: () => void; fullscreen: boolean; onFullscreen?: () => void }

export default function AppTopbar({ menuOpen, onMenu, onCustomize, fullscreen, onFullscreen }: Props) {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { authData, role } = usePermissions();
  const dark = useAppConfig().theme === 'dark';
  const [profile, setProfile] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const page = findNavItem(pathname);
  const name = authData.name || authData.username || '-';
  const avatar = <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold uppercase text-primary-foreground">{name.split(/\s+/).slice(0, 2).map(w => w[0]).join('')}</span>;

  return (
    <header className="z-30 shrink-0 border-b border-slate-200 bg-white pr-[--sar] pt-[--sat] dark:border-slate-800 dark:bg-[#0f172a]">
      <div className="flex h-14 items-center gap-1 px-2 sm:h-16 sm:gap-2 sm:px-6">
        <button type="button" aria-label={t('Buka atau tutup menu')} aria-controls="app-sidebar" aria-expanded={menuOpen} className={round} onClick={onMenu}><Menu className="size-[22px]" /></button>
        <div className="min-w-0 flex-1 pl-1 sm:pl-2">
          <h1 className="truncate text-[15px] font-semibold leading-tight text-slate-900 dark:text-white">{page ? t(page.label) : 'Moora POS'}</h1>
          {page && <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{t(page.note)}</p>}
        </div>
        <OutletSwitcher />
        <OfflineSyncStatus />
        <NotificationCenter />
        <LanguageMenu />
        <button type="button" aria-label={t(dark ? 'Mode terang' : 'Mode gelap')} className={round} onClick={() => updateConfig({ theme: dark ? 'light' : 'dark' })}>{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
        {onFullscreen && <button type="button" aria-label={t(fullscreen ? 'Keluar layar penuh' : 'Layar penuh')} className={`${round} max-sm:hidden`} onClick={onFullscreen}>{fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}</button>}
        <button type="button" aria-label={t('Kustomisasi tampilan')} className={`${round} max-lg:hidden`} onClick={onCustomize}><Settings2 className="size-5" /></button>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={t('Menu pengguna')} className="flex shrink-0 items-center gap-3 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
            {avatar}
            <span className="hidden text-left md:block">
              <span className="block max-w-40 truncate text-sm font-medium leading-tight text-slate-900 dark:text-white">{name}</span>
              <span className="block text-xs uppercase leading-tight tracking-wide text-slate-500 dark:text-slate-400">{role && ROLE_LABEL[role]}</span>
            </span>
            <ChevronDown className="hidden size-4 text-slate-500 md:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="mb-1 flex items-center gap-3 border-b px-2 pb-3 pt-1.5">
              {avatar}
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted-foreground">{authData.username}</span></span>
            </div>
            <DropdownMenuItem className="gap-3 py-2.5" onSelect={() => setProfile(true)}><User className="size-4" />{t('Profil Saya')}</DropdownMenuItem>
            <DropdownMenuItem className="gap-3 py-2.5 text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400" onSelect={() => setLeaving(true)}><LogOut className="size-4" />{t('Keluar')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={profile} onOpenChange={setProfile}>
        <DialogContent className="max-w-sm" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{t('Profil Saya')}</DialogTitle></DialogHeader>
          <dl className="divide-y text-sm">
            {[['Nama lengkap', authData.name], ['Username', authData.username], ['Peran', role && ROLE_LABEL[role]], ['Nomor WhatsApp', authData.whatsapp]].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{t(label!)}</dt><dd className="min-w-0 truncate font-medium">{value || '-'}</dd></div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>

      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Keluar')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Akhiri sesi dan kembali ke halaman login?')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Batal')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => void logout().finally(() => navigate('/login', { replace: true }))}>{t('Keluar')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}
