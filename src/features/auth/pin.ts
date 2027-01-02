import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { isPin, waitAfter } from '@/domain/pin';
import { isOutletRole, normalizeRole } from '@/domain/roles';
import { readSession } from '@/hooks/use-permissions';
import { auth } from '@/lib/firebase';

/**
 * Sidik PIN akun yang sedang masuk. Hanya ada di perangkat ini, supaya buka dan tutup shift
 * tetap bisa disahkan tanpa internet. PIN aslinya tidak pernah disimpan.
 */
interface Seal {
  uid: string;
  salt: string;
  hash: string;
  pin: boolean;
  wrong: number;
  until: number;
}
const KEY = 'moora_pin';
const ROUNDS = 150_000;

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toBytes = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function digest(secret: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
    key,
    256,
  );
  return toText(new Uint8Array(bits));
}

function read(): Seal | null {
  try {
    const seal = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Seal | null;
    return seal && seal.uid === auth.currentUser?.uid ? seal : null;
  } catch {
    return null;
  }
}
const write = (seal: Seal) => localStorage.setItem(KEY, JSON.stringify(seal));

/** Dipanggil setelah server menerima PIN atau kata sandinya. */
export async function sealPin(uid: string, secret: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  write({
    uid,
    salt: toText(salt),
    hash: await digest(secret, salt),
    pin: isPin(secret),
    wrong: 0,
    until: 0,
  });
}
export const forgetPin = () => localStorage.removeItem(KEY);

/** Papan angka hanya dipakai bila akunnya memang memakai PIN. */
export const usesPin = (): boolean => read()?.pin === true;

/** Melempar pesan yang siap ditampilkan bila PIN salah atau belum bisa diperiksa. */
export async function verifyPin(secret: string): Promise<void> {
  const seal = read();
  if (!seal) return verifyOnline(secret);
  const left = seal.until - Date.now();
  if (left > 0)
    throw new Error(
      `Terlalu banyak percobaan. Coba lagi ${Math.ceil(left / 60_000)} menit lagi.`,
    );
  if ((await digest(secret, toBytes(seal.salt))) === seal.hash) {
    if (seal.wrong) write({ ...seal, wrong: 0, until: 0 });
    return;
  }
  const wrong = seal.wrong + 1;
  const wait = waitAfter(wrong);
  write({ ...seal, wrong, until: wait ? Date.now() + wait : 0 });
  throw new Error(seal.pin ? 'PIN salah.' : 'Kata sandi salah.');
}

/** Sesi dari versi lama belum punya sidik PIN, jadi sekali ini diperiksa ke server. */
async function verifyOnline(secret: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Sesi berakhir. Masuk lagi.');
  try {
    await reauthenticateWithCredential(
      user,
      EmailAuthProvider.credential(user.email, secret),
    );
  } catch (e) {
    const code = (e as { code?: string }).code;
    throw new Error(
      code === 'auth/network-request-failed'
        ? 'Perlu internet sekali untuk memeriksa PIN ini.'
        : code === 'auth/too-many-requests'
          ? 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'
          : 'PIN atau kata sandi salah.',
    );
  }
  await sealPin(user.uid, secret);
}

// ── Permintaan PIN ───────────────────────────────────────────────────────

export interface PinRequest {
  title: string;
  answer: (ok: boolean) => void;
}
let request: PinRequest | null = null;
const listeners = new Set<() => void>();
const show = (next: PinRequest | null) => {
  request = next;
  listeners.forEach((listener) => listener());
};
export const pinRequest = () => request;
export function watchPin(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Meminta PIN sebelum tindakan yang menyangkut uang. Hanya untuk akun outlet: tablet kasir
 * dipakai bersama, sedangkan owner dan admin memakai perangkat sendiri.
 */
export function askPin(title: string): Promise<boolean> {
  if (!isOutletRole(normalizeRole(readSession().role)))
    return Promise.resolve(true);
  request?.answer(false);
  return new Promise((resolve) =>
    show({
      title,
      answer: (ok) => {
        show(null);
        resolve(ok);
      },
    }),
  );
}
