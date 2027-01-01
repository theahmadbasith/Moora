import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronRight, X } from 'lucide-react';
import { homePath } from '@/domain/roles';
import { usePermissions } from '@/hooks/use-permissions';
import { useBackClose } from '@/lib/back';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { isActivePath, useNavGroups, type NavItem } from './nav';

const ACTIVE = 'nav-active text-white shadow-md';

interface Props { hidden: boolean; overlay: boolean; mobileOpen: boolean; dark: boolean; storeName: string; logo: string; openBills: number; onClose: () => void }

export default function AppSidebar({ hidden, overlay, mobileOpen, dark, storeName, logo, openBills, onClose }: Props) {
  const t = useT();
  const { who } = usePermissions();
  const { pathname } = useLocation();
  const groups = useNavGroups();
  const current = groups.find(g => g.items.some(i => isActivePath(i.path, pathname)))?.label;
  const [open, setOpen] = useState(current);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => setOpen(current), [current]);
  useEffect(() => { nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }); }, [pathname]);
  useBackClose(mobileOpen, onClose);

  const idle = dark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800';
  const row = 'flex min-h-[38px] w-full items-center gap-2.5 rounded-md px-3 text-[15px] transition-colors max-lg:min-h-11';
  const badge = (item: NavItem, active: boolean) => item.path === '/admin/orders' && openBills > 0 && (
    <span className={cn('ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums', active ? 'bg-white text-primary' : 'bg-primary text-white')}>
      {openBills > 99 ? '99+' : openBills}
    </span>
  );

  return (
    <>
      {mobileOpen && <div className={cn('fixed inset-0 z-40 bg-slate-900/50', !overlay && 'lg:hidden')} aria-hidden="true" onClick={onClose} />}
      <aside
        id="app-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r pb-[--sab] pl-[--sal] pt-[--sat] transition-[transform,visibility] duration-300 max-lg:w-72 max-lg:max-w-[85vw]',
          dark ? 'border-slate-800 bg-[#0f172a]' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f172a]',
          mobileOpen ? 'translate-x-0 shadow-2xl' : 'invisible -translate-x-full',
          !hidden && 'lg:visible lg:translate-x-0 lg:shadow-none',
        )}
      >
        <div className={cn('flex h-16 shrink-0 items-center gap-3 border-b px-5 lg:h-20', dark ? 'border-slate-800' : 'border-slate-100 dark:border-slate-800')}>
          <Link to={homePath(who)} className="flex min-w-0 flex-1 items-center gap-3">
            <img src={logo} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
            <span className="min-w-0">
              <span className={cn('block truncate text-lg font-extrabold leading-tight', dark ? 'text-white' : 'text-slate-900 dark:text-white')}>{storeName}</span>
              <span className={cn('block truncate text-[11px]', dark ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400')}>{t('Kasir Multi Outlet')}</span>
            </span>
          </Link>
          <button type="button" aria-label={t('Tutup menu')} className={cn('-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-500', !overlay && 'lg:hidden')} onClick={onClose}><X className="size-5" /></button>
        </div>
        <nav ref={nav} aria-label={t('Navigasi utama')} className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3">
          {groups.map(g => {
            if (g.items.length === 1) {
              const item = g.items[0];
              const active = isActivePath(item.path, pathname);
              return (
                <NavLink key={g.label} to={item.path} end={item.path === '/admin'} className={cn(row, active ? ACTIVE : idle)}>
                  <item.icon className="size-[19px] shrink-0" />
                  <span className="truncate">{t(item.label)}</span>
                  {badge(item, active)}
                </NavLink>
              );
            }
            const shown = open === g.label;
            return (
              <div key={g.label}>
                <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? undefined : g.label)} className={cn(row, idle, g.label === current && 'font-semibold')}>
                  <g.icon className="size-[19px] shrink-0" />
                  <span className="flex-1 truncate text-left">{t(g.label)}</span>
                  {!shown && g.label === 'Penjualan' && openBills > 0 && <span className="size-2 rounded-full bg-primary" />}
                  <ChevronRight className={cn('size-4 opacity-70 transition-transform', shown && 'rotate-90')} />
                </button>
                {shown && (
                  <div className={cn('ml-[21px] mt-1 space-y-0.5 border-l pl-2', dark ? 'border-slate-700' : 'border-slate-200 dark:border-slate-700')}>
                    {g.items.map(item => {
                      const active = isActivePath(item.path, pathname);
                      return (
                        <NavLink key={item.path} to={item.path} className={cn('flex min-h-9 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm leading-snug transition-colors max-lg:min-h-11', active ? ACTIVE : idle)}>
                          <item.icon className={cn('size-4 shrink-0', !active && 'opacity-70')} />
                          <span className="min-w-0">{t(item.label)}</span>
                          {badge(item, active)}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
