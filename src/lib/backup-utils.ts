import {
  collection,
  doc,
  getDocsFromServer,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

/** Data yang boleh ditimpa saat pemulihan. */
const MASTER = [
  'store_settings',
  'brands',
  'outlets',
  'categories',
  'products',
  'outlet_products',
  'vouchers',
  'payment_methods',
  'suppliers',
  'customers',
  'expense_categories',
  'expenses',
  'stock_ins',
  'stock_outs',
  'hpp_history',
  'stock_opnames',
  'ingredients',
  'recipes',
  'ingredient_moves',
  'price_rules',
  'receivables',
  'employees',
  'employee_pay',
  'recurring_bills',
];
/** Riwayat penjualan ikut dicadangkan, tetapi tidak pernah ditimpa. Akun tidak ikut karena berisi kata sandi. */
const HISTORY = [
  'transactions',
  'transaction_items',
  'daily_stats',
  'sales_archive',
  'shifts',
  'stock_transfers',
  'attendances',
];

export async function exportAllDataToJSON(): Promise<Blob> {
  // Selalu dari server: salinan di perangkat bisa belum lengkap.
  const data: Record<string, unknown[]> = {};
  for (const name of [...MASTER, ...HISTORY]) {
    const rows = await getDocsFromServer(collection(db, name));
    data[name] = rows.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  return new Blob(
    [
      JSON.stringify({
        version: '2.0',
        timestamp: new Date().toISOString(),
        data,
      }),
    ],
    { type: 'application/json' },
  );
}

export async function importAllDataFromJSON(file: File): Promise<number> {
  let parsed: any;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    parsed = null;
  }
  if (!parsed?.data || typeof parsed.data !== 'object')
    throw new Error('Berkas ini bukan cadangan Moora POS.');
  let count = 0;
  for (const name of MASTER) {
    const rows = Array.isArray(parsed.data[name])
      ? parsed.data[name].filter((r: any) => r?.id)
      : [];
    for (let i = 0; i < rows.length; i += 400) {
      const batch = writeBatch(db);
      const part = rows.slice(i, i + 400);
      for (const row of part)
        batch.set(doc(db, name, String(row.id)), row, { merge: true });
      await batch.commit();
      count += part.length;
    }
  }
  return count;
}
