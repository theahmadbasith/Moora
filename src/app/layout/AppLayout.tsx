import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { startCustomerNotices } from '@/data/customer-notice';
import { startSyncWatch } from '@/data/sync';
import { useOrders } from '@/data/use-orders';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useAppConfig } from '@/lib/app-config';
import { useScreenAwake } from '@/lib/awake';
import { useT } from '@/lib/i18n';
import { checkForUpdate, updateTarget } from '@/lib/updates';
import { useWidgetSync } from '@/features/widget/use-widget-sync';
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
import LogoutDialog from './LogoutDialog';
import UpdateBanner from './UpdateBanner';

const MINI_KEY = 'moora_sidebar_ciut';

export default function AppLayout() {
  const t = useT();
  const config = useAppConfig();
  const { pathname } = useLocation();
  const { canView, authData } = usePermissions();
  const store = useDbQuery<StoreSettings>('storeSettings')?.[0];
  const today = useMemo(() => startOfDay(new Date()), []);
  const { orders } = useOrders({ since: today });
  const openBills = canView('activeOrders')
    ? orders.filter(
        (o) =>
          o.status === 'belum lunas' ||
          (o.status === 'lunas' && isInProgress(o.kitchenStatus)),
      ).length
    : 0;

  const [mini, setMini] = useState(
    () => localStorage.getItem(MINI_KEY) === '1',
  );
  const [leaving, setLeaving] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const closeMenu = useCallback(() => setMobileOpen(false), []);

  // Layar dapur tidak boleh padam walau pilihan perangkatnya otomatis.
  useScreenAwake(config.screen === 'on' || pathname === '/admin/kitchen');
  useEffect(startSyncWatch, []);
  useEffect(startCustomerNotices, []);
  useWidgetSync(orders);
  useEffect(() => {
    if (!updateTarget()) return;
    const check = () => {
      if (!document.hidden) void checkForUpdate(true);
    };
    // Menunggu sebentar supaya tidak berebut jaringan dengan data kasir saat aplikasi baru dibuka.
    const timer = setTimeout(check, 8_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  useEffect(() => {
    setMobileOpen(false);
    main.current?.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const horizontal = config.navLayout === 'horizontal';
  // Kasir memakai seluruh layar: di tablet menu samping dibuka lewat tombol.
  const till = pathname === '/admin/cashier';
  const wide = horizontal || till;
  const toggleMenu = () => {
    if (wide || window.matchMedia('(max-width: 1023px)').matches)
      return setMobileOpen((o) => !o);
    localStorage.setItem(MINI_KEY, mini ? '0' : '1');
    setMini(!mini);
  };
  const toggleFullscreen = () => {
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(console.warn);
  };

  return (
    <div className="app-canvas h-[100dvh] overflow-hidden text-foreground">
      <a href="#main-content" className="skip-link">
        {t('Langsung ke konten')}
      </a>
      <AppSidebar
        hidden={wide}
        mini={mini}
        light={config.sidebar === 'light' && config.theme !== 'dark'}
        mobileOpen={mobileOpen}
        storeName={store?.storeName || 'Moora POS'}
        logo={store?.logo || '/logo.svg'}
        openBills={openBills}
        onClose={closeMenu}
        onMini={toggleMenu}
        onLogout={() => setLeaving(true)}
      />
      <div
        className={cn(
          'flex h-full min-w-0 flex-col transition-[padding] duration-300 max-lg:pl-[--sal]',
          !wide && (mini ? 'lg:pl-[5.25rem]' : 'lg:pl-[17.5rem]'),
        )}
      >
        <AppTopbar
          menuOpen={mobileOpen || (!wide && !mini)}
          onMenu={toggleMenu}
          onCustomize={() => setCustom(true)}
          onLogout={() => setLeaving(true)}
          fullscreen={fullscreen}
          onFullscreen={isMobile() ? undefined : toggleFullscreen}
        />
        {horizontal && <HorizontalNav />}
        <main
          ref={main}
          id="main-content"
          tabIndex={-1}
          className="app-main min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none"
        >
          <div
            className={cn(
              till
                ? 'h-full p-2 sm:p-3'
                : 'mx-auto w-full min-w-0 p-3 pb-[calc(2rem+var(--sab))] sm:p-5 sm:pb-[calc(2rem+var(--sab))] lg:p-6 lg:pb-[calc(2rem+var(--sab))]',
              !till && config.contentLayout === 'boxed' && 'max-w-[1280px]',
            )}
          >
            <RejectedOrders />
            {!till && <UpdateBanner />}
            {/* Ganti outlet memulai ulang halaman supaya tidak ada data outlet lama yang tertinggal. */}
            <Outlet key={authData.outletId ?? 'semua'} />
          </div>
        </main>
      </div>
      <LogoutDialog open={leaving} onOpenChange={setLeaving} />
      <OrderNotifier />
      <AutoTicket />
      <CustomizationDrawer open={custom} onOpenChange={setCustom} />
    </div>
  );
}
