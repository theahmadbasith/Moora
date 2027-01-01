import { useState } from 'react';
import { useOutletScope } from '@/data/scope';
import { usePermissions } from '@/hooks/use-permissions';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';

/** Outlet yang sedang diatur. Kasir terkunci ke outletnya, owner dan admin bisa memilih. */
export function useSelfOrderOutlet() {
  const scope = useOutletScope();
  const { canEdit } = usePermissions();
  const all = useDbQuery<Outlet>('outlets').filter((o) => o.isActive !== false);
  const outlets = all.filter((o) => o.selfOrderEnabled === true);
  const [chosen, setChosen] = useState('');
  const outlet =
    outlets.find((o) => String(o.id) === (scope ?? chosen)) ?? outlets[0];
  return {
    outlet,
    outlets,
    hasOutlets: all.length > 0,
    locked: !!scope,
    choose: setChosen,
    canManage: canEdit('selfOrder'),
  };
}
