/** Menjalankan Moora dengan data contoh di emulator. Tidak menyentuh data asli. Jalankan: npm run dev:local */
import { createServer } from 'vite';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { DEMO_ACCOUNTS, demoData } from './seed-demo.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST)
  throw new Error('Jalankan lewat `npm run dev:local`.');
Object.assign(process.env, {
  VITE_USE_EMULATORS: 'true',
  VITE_FIREBASE_API_KEY: 'demo',
  VITE_FIREBASE_PROJECT_ID: 'demo-moora',
  VITE_FIREBASE_AUTH_DOMAIN: 'localhost',
  VITE_FIREBASE_APP_ID: '1:1:web:1',
});

const app = initializeApp({ projectId: 'demo-moora' });
const db = getFirestore(app);
const seed = demoData();
const server = await createServer({
  server: { host: '127.0.0.1', port: 8080, strictPort: true, open: false },
});
const { cleanAccess, grantList } = await server.ssrLoadModule(
  '/src/domain/roles.ts',
);
for (const { uid, outlets, ...account } of DEMO_ACCOUNTS) {
  const access = cleanAccess(account.role, outlets, {});
  const email = `${uid}@akun.moora`;
  await getAuth(app).createUser({
    uid,
    email,
    password: outlets.length ? '493817' : 'password8',
  });
  seed[`accounts/${uid}`] = {
    ...account,
    outlet_ids: outlets,
    access,
    grants: grantList(access),
    whatsapp: '',
    is_active: true,
  };
  seed[`usernames/${account.username}`] = { uid, email };
}
await Promise.all(
  Object.entries(seed).map(([path, data]) => db.doc(path).set(data)),
);

await server.listen();
console.log(
  'Moora lokal: http://127.0.0.1:8080  (owner / admin / kasir1 / gerobak1 / dapur1, sandi: password8, PIN kasir dan dapur: 493817)',
);
if (process.env.MOORA_E2E) {
  const { spawn } = await import('node:child_process');
  const code = await new Promise((done) =>
    spawn(process.execPath, [process.env.MOORA_E2E], { stdio: 'inherit' }).on(
      'exit',
      done,
    ),
  );
  await server.close();
  process.exit(code ?? 1);
}
