import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { startSyncWatch } from '@/data/sync';
import { useOrders } from '@/data/use-orders';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useAppConfig } from '@/lib/app-config';
import { useScreenAwake } from '@/lib/awake';
import { useT } from '@/lib/i18n';
import { isMobile } from '@/lib/native';
import { cn } from '@/lib/utils';
import AutoTicket from '@/features/kitchen/AutoTicket';
import OrderNotifier from '@/features/notifications/OrderNotifier';
import { isInProgress } from '@/domain/kitchen';
import RejectedOrders from '@/features/sales/components/RejectedOrders';
import AppSidebar from './AppSidebar';
import AppTopbar from './AppTopbar';
import CustomizationDrawer from './CustomizationDrawer';
import HorizontalNav from './HorizontalNav';

const HIDDEN_KEY = 'moora_sidebar_hidden';

export default function AppLayout() {
  const t = useT();
  const config = useAppConfig();
  const { pathname } = useLocation();
  const { canView, authData } = usePermissions();
  const store = useDbQuery<StoreSettings>('storeSettings')?.[0];
  const today = useMemo(() => startOfDay(new Date()), []);
  const { orders } = useOrders({ since: today });
  const openBills = canView('activeOrders') ? orders.filter(o => o.status === 'belum lunas' || (o.status === 'lunas' && isInProgress(o.kitchenStatus))).length : 0;

  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const closeMenu = useCallback(() => setMobileOpen(false), []);

  // Layar dapur tidak boleh padam walau pilihan perangkatnya otomatis.
  useScreenAwake(config.screen === 'on' || pathname === '/admin/kitchen');
  useEffect(startSyncWatch, []);
  useEffect(() => { setMobileOpen(false); main.current?.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const horizontal = config.navLayout === 'horizontal';
  // Kasir memakai seluruh layar: di tablet menu samping dibuka lewat tombol.
  const till = pathname === '/admin/cashier';
  const wide = horizontal || hidden || till;
  const toggleMenu = () => {
    if (horizontal || till || window.matchMedia('(max-width: 1023px)').matches) return setMobileOpen(o => !o);
    localStorage.setItem(HIDDEN_KEY, hidden ? '0' : '1');
    setHidden(!hidden);
  };
  const toggleFullscreen = () => {
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(console.warn);
  };

  return (
    <div className="h-[100dvh] overflow-hidden bg-background text-foreground">
      <a href="#main-content" className="skip-link">{t('Langsung ke konten')}</a>
      <AppSidebar hidden={wide} mobileOpen={mobileOpen} overlay={horizontal || till} dark={config.theme === 'semi-dark'} storeName={store?.storeName || 'Moora POS'} logo={store?.logo || '/logo.svg'} openBills={openBills} onClose={closeMenu} />
      <div className={cn('flex h-full min-w-0 flex-col transition-[padding] duration-300 max-lg:pl-[--sal]', !wide && 'lg:pl-64')}>
        <AppTopbar menuOpen={mobileOpen || !wide} onMenu={toggleMenu} onCustomize={() => setCustom(true)} fullscreen={fullscreen} onFullscreen={isMobile() ? undefined : toggleFullscreen} />
        {horizontal && <HorizontalNav />}
        <main ref={main} id="main-content" tabIndex={-1} className="app-main min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          <div className={cn(till ? 'h-full p-2 sm:p-3' : 'mx-auto w-full min-w-0 p-3 pb-[calc(2rem+var(--sab))] sm:p-5 sm:pb-[calc(2rem+var(--sab))] lg:p-6 lg:pb-[calc(2rem+var(--sab))]', !till && config.contentLayout === 'boxed' && 'max-w-[1280px]')}>
            <RejectedOrders />
            {/* Ganti outlet memulai ulang halaman supaya tidak ada data outlet lama yang tertinggal. */}
            <Outlet key={authData.outletId ?? 'semua'} />
          </div>
        </main>
      </div>
      <OrderNotifier />
      <AutoTicket />
      <CustomizationDrawer open={custom} onOpenChange={setCustom} />
    </div>
  );
}
