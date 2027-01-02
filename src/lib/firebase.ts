import {
  deleteApp,
  initializeApp,
  getApps,
  type FirebaseApp,
} from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  connectFirestoreEmulator,
} from 'firebase/firestore';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
  type Persistence,
} from 'firebase/auth';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
} from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Pastikan hanya ada 1 instance Firebase App
const app =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Inisialisasi Firestore dengan persistentLocalCache (Firestore SDK v9.20+ / v10+)
// Ini menggantikan enableIndexedDbPersistence yang sudah deprecated.
// persistentMultipleTabManager memungkinkan cache bekerja di multi-tab tanpa error.
let db: ReturnType<typeof getFirestore>;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  // Fallback jika sudah diinisialisasi sebelumnya (HMR / dev reload)
  db = getFirestore(app);
}

// Pengembangan lokal terhadap emulator, tidak pernah ikut ke build produksi.
const useEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';
if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8188);

/** Tanpa modul login popup, supaya WebView tidak memuat iframe Google saat aplikasi dibuka. */
function openAuth(
  target: FirebaseApp,
  persistence: Persistence | Persistence[],
): Auth {
  const opened = initializeAuth(target, { persistence });
  if (useEmulators)
    connectAuthEmulator(opened, 'http://127.0.0.1:9199', {
      disableWarnings: true,
    });
  return opened;
}

const auth = openAuth(app, [
  indexedDBLocalPersistence,
  browserLocalPersistence,
]);

/** Database atas nama login kedua, tanpa simpanan di perangkat. */
export function secondDb(second: Auth) {
  const opened = getFirestore(second.app);
  if (useEmulators) connectFirestoreEmulator(opened, '127.0.0.1', 8188);
  return opened;
}

/** Membuat akun lain tanpa mengganti sesi admin yang sedang login. */
export async function withSecondAuth<T>(
  run: (auth: Auth) => Promise<T>,
): Promise<T> {
  const second = initializeApp(firebaseConfig, `akun-${crypto.randomUUID()}`);
  try {
    return await run(openAuth(second, inMemoryPersistence));
  } finally {
    await deleteApp(second);
  }
}

// Analytics — hanya di browser yang mendukung
isAnalyticsSupported()
  .then((supported) => {
    if (supported && import.meta.env.VITE_USE_EMULATORS !== 'true')
      getAnalytics(app);
  })
  .catch(() => {});

export { app, auth, db };
