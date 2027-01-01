import {
  cleanAccess,
  grantList,
  presetAccess,
  type Access,
  type AccessMap,
  type Role,
} from '@/domain/roles';

/** Dokumen akun persis seperti yang ditulis aplikasi. */
export function accountDoc(
  role: Role,
  outlets: string[] = [],
  access?: Record<string, Access>,
) {
  const map: AccessMap = cleanAccess(
    role,
    outlets,
    access ??
      Object.fromEntries(
        (role === 'owner' ? ['*'] : outlets).map((o) => [
          o,
          presetAccess(role),
        ]),
      ),
  );
  return {
    username: `${role}-${outlets.join('-') || 'all'}`,
    name: role,
    whatsapp: '',
    role,
    outlet_ids: outlets,
    access: map,
    grants: grantList(map),
    is_active: true,
  };
}
