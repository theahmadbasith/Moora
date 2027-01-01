import { usePermissions } from '@/hooks/use-permissions';
import { isOutletRole } from '@/domain/roles';

/** Id outlet yang sedang dipakai kasir atau dapur; null untuk owner dan admin yang melihat semua. */
export function useOutletScope(): string | null {
  const { role, authData } = usePermissions();
  return isOutletRole(role) ? String(authData.outletId ?? '-') : null;
}
