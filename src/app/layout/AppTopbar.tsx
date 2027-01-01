import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ChevronDown,
  LogOut,
  Maximize,
  Menu,
  Minimize,
  Moon,
  Settings2,
  Sun,
  User,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ROLE_LABEL } from '@/domain/roles';
import { usePermissions } from '@/hooks/use-permissions';
import { updateConfig, useAppConfig } from '@/lib/app-config';
import { useT } from '@/lib/i18n';
import OfflineSyncStatus from '@/features/settings/components/OfflineSyncStatus';
import NotificationCenter from '@/features/notifications/NotificationCenter';
import LanguageMenu from './LanguageMenu';
import OutletSwitcher from './OutletSwitcher';
import { initials } from '@/lib/initials';
import { findNavItem } from './nav';

const round =
  'grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground';

interface Props {
  menuOpen: boolean;
  onMenu: () => void;
  onCustomize: () => void;
  onLogout: () => void;
  fullscreen: boolean;
  onFullscreen?: () => void;
}

export default function AppTopbar({
  menuOpen,
  onMenu,
  onCustomize,
  onLogout,
  fullscreen,
  onFullscreen,
}: Props) {
  const t = useT();
  const { pathname } = useLocation();
  const { authData, role } = usePermissions();
  const dark = useAppConfig().theme === 'dark';
  const [profile, setProfile] = useState(false);
  const page = findNavItem(pathname);
  const name = authData.name || authData.username || '-';
  const avatar = (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
      {initials(name)}
    </span>
  );

  return (
    <header className="app-bar z-30 shrink-0 pr-[--sar] pt-[--sat]">
      <div className="flex h-14 items-center gap-1 px-2 sm:h-16 sm:gap-2 sm:px-6">
        <button
          type="button"
          aria-label={t('Buka atau tutup menu')}
          aria-controls="app-sidebar"
          aria-expanded={menuOpen}
          className={round}
          onClick={onMenu}
        >
          <Menu className="size-[22px]" />
        </button>
        <div className="min-w-0 flex-1 pl-1 sm:pl-2">
          <h1 className="truncate text-base font-bold leading-tight tracking-tight sm:text-lg">
            {page ? t(page.label) : 'Moora POS'}
          </h1>
          {page && (
            <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
              {t(page.note)}
            </p>
          )}
        </div>
        <OutletSwitcher />
        <OfflineSyncStatus />
        <NotificationCenter />
        <div className="max-sm:hidden">
          <LanguageMenu />
        </div>
        <button
          type="button"
          aria-label={t(dark ? 'Mode terang' : 'Mode gelap')}
          className={`${round} max-sm:hidden`}
          onClick={() => updateConfig({ theme: dark ? 'light' : 'dark' })}
        >
          {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        {onFullscreen && (
          <button
            type="button"
            aria-label={t(fullscreen ? 'Keluar layar penuh' : 'Layar penuh')}
            className={`${round} max-sm:hidden`}
            onClick={onFullscreen}
          >
            {fullscreen ? (
              <Minimize className="size-5" />
            ) : (
              <Maximize className="size-5" />
            )}
          </button>
        )}
        <button
          type="button"
          aria-label={t('Kustomisasi tampilan')}
          className={`${round} max-lg:hidden`}
          onClick={onCustomize}
        >
          <Settings2 className="size-5" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t('Menu pengguna')}
            className="flex shrink-0 items-center gap-3 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {avatar}
            <span className="hidden text-left md:block">
              <span className="block max-w-40 truncate text-sm font-medium leading-tight text-slate-900 dark:text-white">
                {name}
              </span>
              <span className="block text-xs uppercase leading-tight tracking-wide text-slate-500 dark:text-slate-400">
                {role && ROLE_LABEL[role]}
              </span>
            </span>
            <ChevronDown className="hidden size-4 text-slate-500 md:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="mb-1 flex items-center gap-3 border-b px-2 pb-3 pt-1.5">
              {avatar}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {authData.username}
                </span>
              </span>
            </div>
            <DropdownMenuItem
              className="gap-3 py-2.5"
              onSelect={() => setProfile(true)}
            >
              <User className="size-4" />
              {t('Profil Saya')}
            </DropdownMenuItem>
            {/* Di ponsel bilah atas hanya memuat yang sering dipakai; sisanya ada di sini. */}
            <DropdownMenuItem
              className="gap-3 py-2.5 sm:hidden"
              onSelect={() => updateConfig({ theme: dark ? 'light' : 'dark' })}
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {t(dark ? 'Mode terang' : 'Mode gelap')}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="gap-3 py-2.5 lg:hidden"
              onSelect={onCustomize}
            >
              <Settings2 className="size-4" />
              {t('Kustomisasi tampilan')}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="gap-3 py-2.5 text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
              onSelect={() => onLogout()}
            >
              <LogOut className="size-4" />
              {t('Keluar')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={profile} onOpenChange={setProfile}>
        <DialogContent className="sm:max-w-sm" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t('Profil Saya')}</DialogTitle>
          </DialogHeader>
          <dl className="divide-y text-sm">
            {[
              ['Nama lengkap', authData.name],
              ['Username', authData.username],
              ['Peran', role && ROLE_LABEL[role]],
              ['Nomor WhatsApp', authData.whatsapp],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-muted-foreground">{t(label!)}</dt>
                <dd className="min-w-0 truncate font-medium">{value || '-'}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </header>
  );
}
