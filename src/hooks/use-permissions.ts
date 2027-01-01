import { useSyncExternalStore } from 'react';
import {
  can,
  normalizeRole,
  type AccessMap,
  type Module,
  type Who,
} from '@/domain/roles';

export interface Session {
  uid?: string;
  role?: string;
  username?: string;
  name?: string;
  whatsapp?: string;
  /** Semua outlet yang boleh dibuka akun ini. */
  outletIds?: string[];
  /** Outlet yang sedang dipakai di perangkat ini. */
  outletId?: string | null;
  access?: AccessMap;
}

export const SESSION_KEY = 'admin_auth';

let lastRaw: string | null = null;
let lastParsed: Session = {};
const listeners = new Set<() => void>();

export function readSession(): Session {
  const raw = localStorage.getItem(SESSION_KEY);
  if (raw === lastRaw) return lastParsed;
  lastRaw = raw;
  try {
    lastParsed = raw ? JSON.parse(raw) : {};
  } catch {
    lastParsed = {};
  }
  return lastParsed;
}

/** Panggil setelah sesi ditulis atau dihapus agar tampilan ikut berubah. */
export function notifyAuthChange() {
  listeners.forEach((listener) => listener());
}

/** Keranjang yang belum disimpan. Ikut dihapus saat akun atau outlet berganti. */
export const CART_DRAFT_KEY = 'moora_cart_draft';

export function writeSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  // Form stok dan pengeluaran memakai outlet ini sebagai pilihan awal.
  if (session.outletId)
    localStorage.setItem('moora_active_outlet_id', session.outletId);
  notifyAuthChange();
}

/** Pindah outlet untuk akun yang memegang beberapa outlet. */
export function switchOutlet(outletId: string) {
  const session = readSession();
  if (!session.outletIds?.includes(outletId) || session.outletId === outletId)
    return;
  localStorage.removeItem(CART_DRAFT_KEY);
  writeSession({ ...session, outletId });
}

export const sessionWho = (session: Session | null | undefined): Who => ({
  role: normalizeRole(session?.role),
  outletId: session?.outletId,
  access: session?.access,
});

function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Modul yang boleh membaca transaksi. Harus sama dengan aturan di firestore.rules. */
const SALES_READERS: Module[] = [
  'dashboard',
  'reports',
  'history',
  'shifts',
  'customers',
  'cashier',
  'activeOrders',
  'kitchen',
];
/** Akun yang hanya mengurus stok tidak bisa membaca penjualan. */
export const useReadsSales = (): boolean =>
  SALES_READERS.some(usePermissions().canView);

export function usePermissions() {
  const authData = useSyncExternalStore(subscribe, readSession, readSession);
  const who = sessionWho(authData);
  return {
    authData,
    who,
    role: who.role,
    isOwner: who.role === 'owner',
    isAdmin: who.role === 'admin',
    canView: (module: Module) => can(who, module, 'view'),
    canEdit: (module: Module) => can(who, module, 'edit'),
  };
}
