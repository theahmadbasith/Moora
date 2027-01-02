/** Akun dan outlet. Ditulis langsung ke Firebase; batas hak aksesnya ada di firestore.rules. */
import {
  channelSetting,
  type ChannelId,
  type ChannelSettings,
} from '@/domain/channels';
import type { Point } from '@/domain/geo';
import type { ServiceMode } from '@/domain/service-mode';
import { createUserWithEmailAndPassword, updatePassword } from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  query,
  runTransaction,
  where,
  type Transaction,
} from 'firebase/firestore';
import { isPin, pinProblem } from '@/domain/pin';
import {
  cleanAccess,
  grantList,
  isOutletRole,
  normalizeRole,
  type AccessMap,
  type Role,
} from '@/domain/roles';
import { friendlyError, withTimeout } from '@/features/auth/auth';
import { auth, db, withSecondAuth } from '@/lib/firebase';

export interface Account {
  id: string;
  username: string;
  name: string;
  whatsapp: string;
  role: Role | null;
  outletIds: string[];
  access: AccessMap;
  isActive: boolean;
}
export interface AccountInput {
  id?: string;
  username: string;
  name: string;
  whatsapp?: string;
  role: Role;
  outletIds?: string[];
  access?: AccessMap;
  password?: string;
  isActive?: boolean;
}
export interface MenuRow {
  productId: string;
  isActive: boolean;
  price: number | null;
  stock: number;
  minStock: number;
}
export interface OutletInput {
  id?: string;
  brandId: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  isActive: boolean;
  qrisString?: string;
  qrisAccountName?: string;
  kitchenEnabled?: boolean;
  selfOrderEnabled?: boolean;
  serviceMode?: ServiceMode;
  channels?: ChannelSettings;
  location?: Point | null;
  attendanceRadius?: number;
  attendancePhoto?: boolean;
}

const text = (v: unknown, max = 200) =>
  String(v ?? '')
    .trim()
    .slice(0, max);
const friendly = <T>(work: Promise<T>) =>
  work.catch((e) => {
    throw friendlyError(e);
  });

export function listAccounts(): Promise<Account[]> {
  return friendly(
    withTimeout(getDocsFromServer(collection(db, 'accounts'))).then((snap) =>
      snap.docs
        .map((d) => {
          const a = d.data();
          return {
            id: d.id,
            username: a.username,
            name: a.name,
            whatsapp: a.whatsapp ?? '',
            role: normalizeRole(a.role),
            outletIds: Array.isArray(a.outlet_ids)
              ? a.outlet_ids.map(String)
              : [],
            access: a.access ?? {},
            isActive: a.is_active === true,
          };
        })
        .sort((a, b) => a.username.localeCompare(b.username)),
    ),
  );
}

function check(input: AccountInput) {
  const username = text(input.username).toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username) || /^\.+$/.test(username)) {
    throw new Error(
      'Username harus 3-32 karakter: huruf, angka, titik, garis bawah, atau strip.',
    );
  }
  if (!text(input.name)) throw new Error('Nama akun wajib diisi.');
  const password = input.password ?? '';
  if (!input.id && !password) throw new Error('Password wajib diisi.');
  if (password && isOutletRole(input.role) && isPin(password)) {
    const problem = pinProblem(password);
    if (problem) throw new Error(problem);
  } else if (password && (password.length < 8 || password.length > 72))
    throw new Error(
      isOutletRole(input.role)
        ? 'PIN harus 6 angka.'
        : 'Password harus 8-72 karakter.',
    );
  if (
    input.id &&
    input.id === auth.currentUser?.uid &&
    input.isActive === false
  )
    throw new Error('Anda tidak bisa menonaktifkan akun sendiri.');
  return { username, password };
}

interface NewLogin {
  uid: string;
  email: string;
}

/**
 * Menjalankan `save` dengan login baru di Firebase Auth. Login itu dihapus lagi bila penyimpanan gagal.
 * Aplikasi tidak bisa mengganti kata sandi akun lain, jadi reset kata sandi juga membuat login baru
 * dan login lamanya kehilangan akses.
 */
export function withNewLogin<T>(
  password: string,
  save: (login: NewLogin) => Promise<T>,
): Promise<T> {
  return withSecondAuth(async (second) => {
    const email = `${crypto.randomUUID()}@akun.moora`;
    const { user } = await createUserWithEmailAndPassword(
      second,
      email,
      password,
    );
    try {
      return await save({ uid: user.uid, email });
    } catch (e) {
      await user
        .delete()
        .catch((err) => console.error('[accounts] login sisa', err));
      throw e;
    }
  });
}

/** Semua pembacaan dilakukan di sini; penulisan dikembalikan untuk dijalankan sesudahnya. */
async function planAccount(
  tx: Transaction,
  input: AccountInput,
  username: string,
  fresh: NewLogin | null,
) {
  const names = (name: string) => doc(db, 'usernames', name);
  const [taken, current] = await Promise.all([
    tx.get(names(username)),
    input.id ? tx.get(doc(db, 'accounts', input.id)) : null,
  ]);
  if (current && !current.exists())
    throw new Error('Akun tidak ditemukan. Muat ulang halaman.');
  if (taken.exists() && taken.data().uid !== input.id)
    throw new Error('Username sudah dipakai.');
  // PIN enam angka hanya cukup untuk akun outlet, tidak untuk akun yang melihat semua outlet.
  if (
    !fresh &&
    isOutletRole(current?.data()?.role) &&
    !isOutletRole(input.role)
  )
    throw new Error('Isi password baru untuk menaikkan peran akun ini.');
  const oldName: string | null = current?.data()?.username ?? null;
  const pointer =
    oldName && oldName !== username ? await tx.get(names(oldName)) : taken;
  const id = fresh?.uid ?? input.id!;
  const email = fresh?.email ?? pointer.data()?.email;
  if (!email)
    throw new Error(
      'Login akun ini tidak ditemukan. Isi password baru untuk membuatnya lagi.',
    );

  return (outletIds: string[]) => {
    const scopes = isOutletRole(input.role)
      ? [...new Set(outletIds.map(String))]
      : [];
    if (isOutletRole(input.role) && !scopes.length)
      throw new Error('Pilih minimal satu outlet untuk akun ini.');
    // Form outlet tidak mengirim hak akses; yang sudah diatur admin tetap dipakai.
    const access = cleanAccess(
      input.role,
      scopes,
      input.access ?? current?.data()?.access ?? {},
    );
    if (oldName && oldName !== username) tx.delete(names(oldName));
    if (input.id && input.id !== id) tx.delete(doc(db, 'accounts', input.id));
    tx.set(doc(db, 'accounts', id), {
      username,
      name: text(input.name),
      whatsapp: text(input.whatsapp, 20),
      role: input.role,
      outlet_ids: scopes,
      access,
      grants: grantList(access),
      is_active: input.isActive !== false,
      updated_at: new Date().toISOString(),
      updated_by: auth.currentUser?.uid ?? null,
    });
    tx.set(names(username), { uid: id, email });
    return id;
  };
}

/** `save` menerima login baru bila akun baru dibuat atau kata sandi akun lain diganti. */
async function withLogin<T>(
  input: AccountInput | null | undefined,
  password: string,
  save: (fresh: NewLogin | null) => Promise<T>,
): Promise<T> {
  if (!input || !password) return save(null);
  const me = auth.currentUser;
  if (me && input.id === me.uid) {
    await updatePassword(me, password);
    return save(null);
  }
  return withNewLogin(password, save);
}

export function saveAccount(input: AccountInput): Promise<{ id: string }> {
  return friendly(
    (async () => {
      const { username, password } = check(input);
      const id = await withLogin(input, password, (fresh) =>
        runTransaction(db, async (tx) => {
          const write = await planAccount(tx, input, username, fresh);
          return write(input.outletIds ?? []);
        }),
      );
      return { id };
    })(),
  );
}

/** Harga tiap menu diatur di Harga Ojek Online. Formulir outlet yang lama terbuka tidak boleh menimpanya. */
const withoutPrices = (channels: ChannelSettings = {}) =>
  Object.fromEntries(
    (Object.keys(channels) as ChannelId[]).map((id) => [
      id,
      channelSetting(channels, id),
    ]),
  );

/** Outlet, akun, dan menunya tersimpan bersama atau tidak sama sekali. */
export function saveOutlet({
  outlet: o,
  account,
  menu = [],
}: {
  outlet: OutletInput;
  account?: AccountInput | null;
  menu?: MenuRow[];
}) {
  return friendly(
    (async () => {
      const code = text(o.code, 8)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      if (!text(o.name)) throw new Error('Nama outlet wajib diisi.');
      if (!code) throw new Error('Kode outlet wajib diisi.');
      if (!o.brandId) throw new Error('Pilih merek outlet.');
      if (menu.length > 400)
        throw new Error('Maksimal 400 produk per penyimpanan.');
      for (const m of menu) {
        const okPrice =
          m.price === null || (Number.isInteger(m.price) && m.price >= 0);
        if (
          !m.productId ||
          String(m.productId).includes('/') ||
          !okPrice ||
          !Number.isFinite(m.stock) ||
          !Number.isFinite(m.minStock)
        ) {
          throw new Error('Data menu tidak valid.');
        }
      }
      const { username, password } = account
        ? check(account)
        : { username: '', password: '' };
      const ref = o.id
        ? doc(db, 'outlets', o.id)
        : doc(collection(db, 'outlets'));
      const [sameCode, stocked] = await withTimeout(
        Promise.all([
          getDocsFromServer(
            query(collection(db, 'outlets'), where('code', '==', code)),
          ),
          o.id
            ? getDocsFromServer(
                query(
                  collection(db, 'outlet_products'),
                  where('outlet_id', '==', o.id),
                ),
              )
            : null,
        ]),
      );
      if (sameCode.docs.some((d) => d.id !== ref.id))
        throw new Error('Kode outlet sudah dipakai.');
      const existing = new Set(stocked?.docs.map((d) => d.id));

      const save = (fresh: NewLogin | null) =>
        runTransaction(db, async (tx) => {
          const current = await tx.get(ref);
          if (o.id && !current.exists())
            throw new Error('Outlet tidak ditemukan.');
          const writeAccount = account
            ? await planAccount(tx, account, username, fresh)
            : null;
          const now = new Date().toISOString();
          tx.set(
            ref,
            {
              id: ref.id,
              brand_id: o.brandId,
              name: text(o.name),
              code,
              address: text(o.address, 500),
              phone: text(o.phone, 20),
              is_active: o.isActive !== false,
              qris_string: text(o.qrisString, 1000),
              qris_account_name: text(o.qrisAccountName),
              ...(o.kitchenEnabled === undefined
                ? {}
                : { kitchen_enabled: o.kitchenEnabled }),
              ...(o.selfOrderEnabled === undefined
                ? {}
                : { self_order_enabled: o.selfOrderEnabled }),
              ...(o.serviceMode === undefined
                ? {}
                : {
                    service_mode: o.serviceMode,
                    channels: withoutPrices(o.channels),
                  }),
              ...(o.location === undefined
                ? {}
                : {
                    latitude: o.location?.latitude ?? null,
                    longitude: o.location?.longitude ?? null,
                  }),
              ...(o.attendanceRadius === undefined
                ? {}
                : { attendance_radius: o.attendanceRadius }),
              ...(o.attendancePhoto === undefined
                ? {}
                : { attendance_photo: o.attendancePhoto }),
              qris_provider: 'manual',
              updated_at: now,
              ...(current.exists() ? {} : { created_at: now }),
            },
            { merge: true },
          );
          for (const m of menu) {
            const id = `${ref.id}_${m.productId}`;
            tx.set(
              doc(db, 'outlet_products', id),
              {
                outlet_id: ref.id,
                product_id: String(m.productId),
                is_active: m.isActive,
                price: m.price,
                min_stock: m.minStock,
                // Stok berjalan milik outlet; form edit yang lama terbuka tidak boleh menimpanya.
                ...(existing.has(id) ? {} : { stock: m.stock }),
              },
              { merge: true },
            );
          }
          return {
            outletId: ref.id,
            accountId:
              writeAccount?.([...(account?.outletIds ?? []), ref.id]) ?? null,
          };
        });
      return withLogin(account, password, save);
    })(),
  );
}
