import { useMemo } from 'react';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import type { Module } from '@/domain/roles';
import { usePermissions } from '@/hooks/use-permissions';
import { useOutletScope } from './scope';

/** Fitur yang dinyalakan admin per outlet. Untuk owner dan admin: aktif bila ada satu outlet yang memakainya. */
export function useOutletFeatures() {
  const outlets = useDbQuery<Outlet>('outlets');
  const scope = useOutletScope();
  return useMemo(() => {
    const mine = outlets.filter(o => o.isActive !== false && (!scope || String(o.id) === scope));
    return { kitchen: mine.some(o => o.kitchenEnabled === true), selfOrder: mine.some(o => o.selfOrderEnabled === true), outlets: mine };
  }, [outlets, scope]);
}

/** Hak akses akun digabung dengan fitur outlet: dapur dan self order hilang bila tidak dinyalakan. */
export function useModuleAccess() {
  const { canView } = usePermissions();
  const features = useOutletFeatures();
  return (module: Module): boolean => {
    if (!canView(module)) return false;
    if (module === 'kitchen') return features.kitchen;
    // Meja & QR, banner, dan pengaturannya tidak ada sampai fitur dinyalakan di Pengaturan, Fitur Outlet.
    if (module === 'selfOrder') return features.selfOrder;
    return true;
  };
}
