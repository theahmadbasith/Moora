import { clearWidget } from '@/features/widget/widget';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { forgetPin, sealPin } from './pin';
import {
  doc,
  getDocFromServer,
  onSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { isOutletRole, normalizeRole } from '@/domain/roles';
import {
  CART_DRAFT_KEY,
  notifyAuthChange,
  readSession,
  SESSION_KEY,
  writeSession,
  type Session,
} from '@/hooks/use-permissions';
import { auth, db } from '@/lib/firebase';
import { closeLive } from '@/data/live';
import { forgetDevice } from '@/lib/push';

const WRONG = 'Username atau password salah.';
const OFFLINE = 'Tidak bisa terhubung ke server. Periksa koneksi internet.';
const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': WRONG,
  'auth/wrong-password': WRONG,
  'auth/user-not-found': WRONG,
  'auth/invalid-email': WRONG,
  'auth/user-disabled': 'Akun ini tidak aktif. Hubungi admin.',
  'auth/too-many-requests':
    'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  'auth/network-request-failed': OFFLINE,
  'auth/operation-not-allowed':
    'Login Email/Password belum diaktifkan di Firebase.',
  'auth/configuration-not-found': 'Firebase Authentication belum diaktifkan.',
  'auth/requires-recent-login':
    'Keluar lalu login lagi sebelum mengganti password sendiri.',
  'auth/weak-password': 'Password terlalu lemah.',
  unavailable: OFFLINE,
  'deadline-exceeded': OFFLINE,
  'permission-denied': 'Akses ditolak.',
};

/** Pesan yang bisa dipahami pengguna untuk galat Firebase; galat aplikasi sendiri diteruskan. */
export function friendlyError(e: unknown): Error {
  const code = (e as { code?: string })?.code;
  if (!code) return e instanceof Error ? e : new Error(String(e));
  console.error('[firebase]', code);
  return new Error(MESSAGES[code] ?? 'Server sedang bermasalah. Coba lagi.');
}

/** Firestore menunggu tanpa batas saat koneksi putus, jadi diberi batas waktu. */
export function withTimeout<T>(work: Promise<T>, ms = 20_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(OFFLINE)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(CART_DRAFT_KEY);
  notifyAuthChange();
}

const outletKey = (uid: string) => `moora_outlet_${uid}`;

function toSession(
  uid: string,
  a: DocumentData,
  current?: string | null,
): Session {
  const outletIds: string[] = Array.isArray(a.outlet_ids)
    ? a.outlet_ids.map(String)
    : [];
  const wanted = current ?? localStorage.getItem(outletKey(uid));
  const outletId =
    wanted && outletIds.includes(wanted) ? wanted : (outletIds[0] ?? null);
  return {
    uid,
    role: a.role,
    outletIds,
    outletId,
    access: a.access ?? {},
    username: a.username,
    name: a.name ?? '',
    whatsapp: a.whatsapp ?? '',
  };
}

/** Outlet pertama yang masih aktif, mulai dari yang terakhir dipakai. */
async function openOutlet(session: Session): Promise<Session> {
  const order = [session.outletId, ...(session.outletIds ?? [])].filter(
    (id, i, all): id is string => !!id && all.indexOf(id) === i,
  );
  for (const id of order) {
    const outlet = (await getDocFromServer(doc(db, 'outlets', id))).data();
    if (outlet && outlet.is_active !== false)
      return { ...session, outletId: id };
  }
  throw new Error('Outlet ini sedang tidak aktif.');
}

async function openSession(
  username: string,
  password: string,
): Promise<Session> {
  const name = username.trim().toLowerCase();
  if (!name || name.includes('/')) throw new Error(WRONG);
  const pointer = (await getDocFromServer(doc(db, 'usernames', name))).data();
  if (!pointer) throw new Error(WRONG);
  const { user } = await signInWithEmailAndPassword(
    auth,
    pointer.email,
    password,
  );
  try {
    const account = (
      await getDocFromServer(doc(db, 'accounts', user.uid))
    ).data();
    const role = normalizeRole(account?.role);
    if (!account || !role || account.is_active !== true)
      throw new Error('Akun ini tidak aktif. Hubungi admin.');
    const session = toSession(user.uid, account);
    return isOutletRole(role) ? await openOutlet(session) : session;
  } catch (e) {
    await signOut(auth);
    throw e;
  }
}

/** Login langsung ke Firebase, sama untuk web, Android, dan desktop. */
export async function login(
  username: string,
  password: string,
): Promise<Session> {
  try {
    const session = await withTimeout(openSession(username, password));
    localStorage.removeItem(CART_DRAFT_KEY);
    if (isOutletRole(normalizeRole(session.role)))
      await sealPin(session.uid!, password).catch((e) =>
        console.error('[pin]', e),
      );
    writeSession(session);
    return session;
  } catch (e) {
    throw friendlyError(e);
  }
}

export async function logout(): Promise<void> {
  // Perangkat bersama: akun yang keluar tidak boleh terus menerima kabar pesanan.
  await Promise.all([forgetDevice(), clearWidget()]);
  forgetPin();
  clearSession();
  closeLive();
  await signOut(auth);
}

/** Sesi tampilan hanya sah bila Firebase juga masih mengenali akunnya. */
export async function restoreSession(): Promise<Session | null> {
  await auth.authStateReady();
  const session = readSession();
  if (auth.currentUser && session.uid === auth.currentUser.uid) return session;
  if (session.role) clearSession();
  return null;
}

/** Mengakhiri sesi begitu akun dinonaktifkan, dihapus, atau berganti peran. Perubahan fitur dan outlet langsung berlaku. */
export function watchAccount(uid: string, onEnded: () => void): () => void {
  return onSnapshot(
    doc(db, 'accounts', uid),
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.metadata.fromCache) return;
      const account = snap.data();
      const session = readSession();
      if (session.uid !== uid) return;
      const stranded =
        isOutletRole(normalizeRole(account?.role)) &&
        !account?.outlet_ids?.length;
      if (
        !account ||
        account.is_active !== true ||
        account.role !== session.role ||
        stranded
      ) {
        onEnded();
        void logout();
        return;
      }
      const next = toSession(uid, account, session.outletId);
      if (next.outletId) localStorage.setItem(outletKey(uid), next.outletId);
      if (JSON.stringify(next) !== JSON.stringify(session)) writeSession(next);
    },
    (e) => console.error('[account]', e.code),
  );
}
