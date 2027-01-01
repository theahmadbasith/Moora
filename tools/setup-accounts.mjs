/**
 * Memindahkan akun lama (koleksi `users`) ke Firebase Auth, `accounts`, dan `usernames`.
 *
 *   npm run accounts:setup                                   hanya memeriksa, tidak mengubah apa pun
 *   npm run accounts:setup -- --apply                        menjalankan pemindahan
 *   MOORA_OWNER_PASSWORD=... npm run accounts:setup -- --apply --owner=namaowner
 *                                                            sekaligus membuat akun owner pertama
 *
 * Aman diulang: akun yang sudah dipindahkan dilewati. Koleksi `users` tidak diubah.
 */
import { randomUUID } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createServer, loadEnv } from 'vite';

const apply = process.argv.includes('--apply');
const ownerName = process.argv
  .find((a) => a.startsWith('--owner='))
  ?.slice(8)
  .trim()
  .toLowerCase();
const ownerPassword = process.env.MOORA_OWNER_PASSWORD ?? '';
const ROLES = {
  owner: 'owner',
  superadmin: 'owner',
  admin: 'admin',
  outlet: 'kasir',
  kasir: 'kasir',
  user: 'kasir',
  dapur: 'dapur',
};
const { cleanAccess, grantList } = await loadRoles();
/** Hak akses bawaan diambil dari sumber yang sama dengan aplikasi. */
async function loadRoles() {
  const server = await createServer({
    root: process.cwd(),
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return await server.ssrLoadModule('/src/domain/roles.ts');
  } finally {
    await server.close();
  }
}
const needsOutlet = (role) => role === 'kasir' || role === 'dapur';
function accountData(role, outlets, fields) {
  const access = cleanAccess(role, outlets, {});
  return {
    whatsapp: '',
    ...fields,
    role,
    outlet_ids: outlets,
    access,
    grants: grantList(access),
  };
}
const USERNAME = /^[a-z0-9._-]{3,32}$/;
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const account = emulator
  ? null
  : JSON.parse(
      loadEnv('production', process.cwd(), '').FIREBASE_SERVICE_ACCOUNT ||
        stop('FIREBASE_SERVICE_ACCOUNT belum ada di .env.'),
    );
const credential = account && cert(account);
const app = initializeApp(
  credential ? { credential } : { projectId: process.env.GCLOUD_PROJECT },
);
const db = getFirestore(app);
const auth = getAuth(app);

if (ownerName !== undefined) {
  if (!USERNAME.test(ownerName))
    stop(
      'Username owner harus 3-32 karakter: huruf, angka, titik, garis bawah, atau strip.',
    );
  if (apply && (ownerPassword.length < 8 || ownerPassword.length > 72))
    stop('Isi MOORA_OWNER_PASSWORD dengan 8-72 karakter.');
}
if (credential) {
  const { access_token } = await credential.getAccessToken();
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${account.project_id}/config`,
    { headers: { Authorization: `Bearer ${access_token}` } },
  );
  const ready = response.ok && (await response.json()).signIn?.email?.enabled;
  if (!ready) {
    const message =
      'Login Email/Password belum aktif. Buka Firebase Console > Authentication > Get started > Email/Password, lalu aktifkan.';
    if (apply) stop(message);
    console.warn(`! ${message}\n`);
  }
}

const [users, accounts, usernames, outlets] = await Promise.all(
  ['users', 'accounts', 'usernames', 'outlets'].map(
    async (name) =>
      new Map(
        (await db.collection(name).get()).docs.map((d) => [d.id, d.data()]),
      ),
  ),
);

async function save(uid, email, data) {
  const batch = db.batch();
  batch.create(db.doc(`accounts/${uid}`), {
    ...data,
    updated_at: new Date().toISOString(),
    updated_by: 'setup',
  });
  batch.create(db.doc(`usernames/${data.username}`), { uid, email });
  await batch.commit();
}

let moved = 0;
const taken = new Set(usernames.keys());
for (const [uid, user] of users) {
  const username = String(user.username ?? '')
    .trim()
    .toLowerCase();
  const skip = (reason) =>
    console.log(`- ${username || uid}: dilewati, ${reason}`);
  const role =
    ROLES[
      String(user.role ?? '')
        .trim()
        .toLowerCase()
    ];
  // Akun lama tanpa outlet masuk ke outlet satu-satunya, hasil `npm run data:migrate`.
  const outlet = user.outlet_id
    ? String(user.outlet_id)
    : outlets.size === 1
      ? [...outlets.keys()][0]
      : null;
  const stored = String(user.password_hash || user.password || '');
  if (accounts.has(uid)) {
    skip('sudah dipindahkan');
    continue;
  }
  if (!role) {
    skip('peran tidak dikenal');
    continue;
  }
  if (!USERNAME.test(username)) {
    skip('username tidak valid');
    continue;
  }
  if (taken.has(username)) {
    skip('username sudah dipakai');
    continue;
  }
  if (needsOutlet(role) && !outlets.has(outlet)) {
    skip('belum punya outlet. Buat lewat Merek & Outlet');
    continue;
  }
  const hashed = /^\$2[aby]\$/.test(stored);
  if (!hashed && (stored.startsWith('sha256:') || stored.length < 6)) {
    skip('format kata sandi lama tidak didukung. Buat ulang akunnya');
    continue;
  }
  taken.add(username);
  if (apply) {
    const email = `${randomUUID()}@akun.moora`;
    if (hashed) {
      const result = await auth.importUsers(
        [{ uid, email, passwordHash: Buffer.from(stored) }],
        { hash: { algorithm: 'BCRYPT' } },
      );
      if (result.failureCount) {
        skip(result.errors[0].error.message);
        continue;
      }
    } else {
      await auth.createUser({ uid, email, password: stored });
    }
    await save(
      uid,
      email,
      accountData(role, needsOutlet(role) ? [outlet] : [], {
        username,
        name: String(user.name || username).slice(0, 200),
        whatsapp: String(user.whatsapp ?? '').slice(0, 20),
        is_active: user.is_active !== false,
      }),
    );
  }
  moved++;
  console.log(
    `- ${username} (${role}): ${apply ? 'dipindahkan, kata sandi tetap' : 'siap dipindahkan'}`,
  );
}

if (ownerName) {
  if (taken.has(ownerName)) stop(`Username ${ownerName} sudah dipakai.`);
  if (apply) {
    const email = `${randomUUID()}@akun.moora`;
    const { uid } = await auth.createUser({ email, password: ownerPassword });
    await save(
      uid,
      email,
      accountData('owner', [], {
        username: ownerName,
        name: ownerName,
        is_active: true,
      }),
    );
  }
  console.log(`- ${ownerName} (owner): ${apply ? 'dibuat' : 'siap dibuat'}`);
} else if (
  ![...accounts.values()].some((a) => a.role === 'owner') &&
  ![...users.values()].some((u) => ROLES[u.role] === 'owner')
) {
  console.log(
    '! Belum ada akun owner. Tambahkan --owner=namaowner untuk membuatnya.',
  );
}
console.log(
  `\n${moved} dari ${users.size} akun lama ${apply ? 'dipindahkan' : 'siap dipindahkan. Tambahkan --apply untuk menjalankan'}.`,
);
process.exit(0);
