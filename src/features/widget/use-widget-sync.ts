import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useNavGroups } from '@/app/layout/nav';
import { useOutletFeatures } from '@/data/features';
import { jakartaDate } from '@/domain/dates';
import { salesToday } from '@/domain/widget';
import { useThemeHue } from '@/hooks/use-theme-color';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import { hasNativeBridge } from '@/lib/native-bridge';
import {
  sendWidget,
  sendWidgetSales,
  subscribeWidget,
  widgetConfig,
} from './widget';

export const useWidgetConfig = () =>
  useSyncExternalStore(subscribeWidget, widgetConfig);

/** Semua halaman yang boleh dibuka akun ini, tanpa pengelompokan. */
export function useShortcutItems() {
  const groups = useNavGroups();
  const key = groups
    .flatMap((group) => group.items.map((item) => item.path))
    .join();
  // useNavGroups membuat larik baru setiap kali digambar; yang penting hanya isinya.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => groups.flatMap((group) => group.items), [key]);
}

const warn = (e: unknown) =>
  console.warn('[widget] belum diperbarui:', (e as Error).message);

type Orders = Parameters<typeof salesToday>[0];

/**
 * Menjaga widget sama dengan pilihan, hak akses, dan tema terbaru. Penjualannya memakai pesanan yang memang sudah
 * dibaca aplikasi, jadi tidak ada pembacaan database tambahan.
 */
export function useWidgetSync(orders: Orders): void {
  const config = useWidgetConfig();
  const items = useShortcutItems();
  const hue = useThemeHue();
  const { canView, authData } = usePermissions();
  const { outlets } = useOutletFeatures();
  const active = hasNativeBridge();
  const allowed = config.showSales && canView('reports');
  const outlet = authData.outletId
    ? outlets.find((o) => String(o.id) === String(authData.outletId))?.name
    : undefined;
  const sold = useMemo(
    () => (active && allowed ? salesToday(orders) : null),
    [active, allowed, orders],
  );

  useEffect(() => {
    if (!active || !items.length) return;
    const timer = setTimeout(
      () => void sendWidget(items, hue, config).catch(warn),
      400,
    );
    return () => clearTimeout(timer);
  }, [active, items, hue, config]);

  useEffect(() => {
    if (!active) return;
    // Saat ramai angkanya berubah terus; cukup dikirim sekali setelah tenang.
    const timer = setTimeout(() => {
      const time = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      void sendWidgetSales(
        sold
          ? {
              title: outlet ? `Penjualan ${outlet}` : 'Penjualan hari ini',
              total: rp(sold.total),
              note: `${sold.count} transaksi lunas`,
              updated: `Diperbarui pukul ${time}`,
              day: jakartaDate(),
              count: sold.count.toLocaleString('id-ID'),
              average: rp(sold.count ? Math.round(sold.total / sold.count) : 0),
            }
          : {},
      ).catch(warn);
    }, 2_000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [active, sold?.total, sold?.count, outlet]);
}
