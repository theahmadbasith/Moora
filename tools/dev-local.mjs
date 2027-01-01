/** Menjalankan Moora dengan data contoh di emulator. Tidak menyentuh data asli. Jalankan: npm run dev:local */
import { createServer } from 'vite';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Jalankan lewat `npm run dev:local`.');
Object.assign(process.env, {
  VITE_USE_EMULATORS: 'true', VITE_FIREBASE_API_KEY: 'demo', VITE_FIREBASE_PROJECT_ID: 'demo-moora',
  VITE_FIREBASE_AUTH_DOMAIN: 'localhost', VITE_FIREBASE_APP_ID: '1:1:web:1',
});

const app = initializeApp({ projectId: 'demo-moora' });
const db = getFirestore(app);
const seed = {
  'brands/teh': { id: 'teh', name: 'Teh Warga', color: '#159468', is_active: true },
  'brands/kopi': { id: 'kopi', name: 'Kopi Warga', color: '#9c4f33', is_active: true },
  'outlets/tw1': { id: 'tw1', brand_id: 'teh', name: 'Teh Warga Alun-alun', code: 'TW1', is_active: true, kitchen_enabled: true, self_order_enabled: true, tables: ['Lantai 1 - 1', 'Lantai 1 - 2', 'Teras - 1'] },
  'outlets/kw1': { id: 'kw1', brand_id: 'kopi', name: 'Kopi Warga Pasar', code: 'KW1', is_active: true },
  'categories/minum': { id: 'minum', name: 'Minuman', color: '#0567c4', icon: '🥤' },
  'products/esteh': { id: 'esteh', name: 'Es Teh', sku: 'ET', category_id: 'minum', price: 5000, hpp: 2000, stock: 0, unit: 'gelas', brand_id: 'teh' },
  'products/tehsusu': { id: 'tehsusu', name: 'Teh Susu', sku: 'TS', category_id: 'minum', price: 9000, hpp: 4000, stock: 0, unit: 'gelas', brand_id: 'teh' },
  'products/kopsus': { id: 'kopsus', name: 'Kopi Susu', sku: 'KS', category_id: 'minum', price: 15000, hpp: 7000, stock: 0, unit: 'gelas', brand_id: 'kopi' },
  'outlet_products/tw1_esteh': { outlet_id: 'tw1', product_id: 'esteh', is_active: true, price: 6000, stock: 20, min_stock: 5 },
  'outlet_products/tw1_tehsusu': { outlet_id: 'tw1', product_id: 'tehsusu', is_active: false, price: null, stock: 0, min_stock: 0 },
  'outlet_products/kw1_kopsus': { outlet_id: 'kw1', product_id: 'kopsus', is_active: true, price: null, stock: 50, min_stock: 5 },
  'payment_methods/tunai': { id: 'tunai', name: 'Tunai', category: 'tunai', provider: 'manual', is_default: true },
  'store_settings/1': { id: '1', store_name: 'Moora POS', address: '', phone: '', receipt_footer: 'Terima kasih', onboarding_done: true, theme_color: '217' },
};
const accounts = [
  { uid: 'owner', username: 'owner', name: 'Owner', role: 'owner', outlets: [] },
  { uid: 'admin', username: 'admin', name: 'Admin', role: 'admin', outlets: [] },
  { uid: 'kasir', username: 'tehwarga1', name: 'Kasir TW1', role: 'kasir', outlets: ['tw1', 'kw1'] },
  { uid: 'dapur', username: 'dapur1', name: 'Dapur TW1', role: 'dapur', outlets: ['tw1'] },
];
const server = await createServer({
  server: { host: '127.0.0.1', port: 8080, strictPort: true, open: false },
});
const { cleanAccess, grantList } = await server.ssrLoadModule('/src/domain/roles.ts');
for (const { uid, outlets, ...account } of accounts) {
  const access = cleanAccess(account.role, outlets, {});
  const email = `${uid}@akun.moora.invalid`;
  await getAuth(app).createUser({ uid, email, password: 'password8' });
  seed[`accounts/${uid}`] = { ...account, outlet_ids: outlets, access, grants: grantList(access), whatsapp: '', is_active: true };
  seed[`usernames/${account.username}`] = { uid, email };
}
await Promise.all(Object.entries(seed).map(([path, data]) => db.doc(path).set(data)));

await server.listen();
console.log('Moora lokal: http://127.0.0.1:8080  (owner / admin / tehwarga1 / dapur1, sandi: password8)');
if (process.env.MOORA_E2E) {
  const { spawn } = await import('node:child_process');
  const code = await new Promise(done => spawn(process.execPath, [process.env.MOORA_E2E], { stdio: 'inherit' }).on('exit', done));
  await server.close();
  process.exit(code ?? 1);
}
