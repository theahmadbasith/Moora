import { readSession, usePermissions } from '@/hooks/use-permissions';
import { isOutletRole, normalizeRole } from '@/domain/roles';

/** Id outlet yang sedang dipakai kasir atau dapur; null untuk owner dan admin yang melihat semua. */
export function useOutletScope(): string | null {
  const { role, authData } = usePermissions();
  return isOutletRole(role) ? String(authData.outletId ?? '-') : null;
}

export function outletScope(): string | null {
  const session = readSession();
  return isOutletRole(normalizeRole(session.role)) ? String(session.outletId ?? '-') : null;
}
