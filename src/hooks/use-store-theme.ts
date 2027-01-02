import { useEffect } from 'react';
import { DEFAULT_HUE } from '@/domain/theme';
import { useDbTable, dbFetch, dbUpdate, type StoreSettings } from './db-hooks';
import { rememberHue } from './use-theme-color';

/**
 * Mengikuti warna tema di pengaturan toko. Hanya dipasang setelah login, karena sebelumnya pengaturan belum
 * boleh dibaca. Halaman login memakai warna terakhir tanpa memuat Firebase, supaya cepat tampil.
 */
export function useStoreTheme() {
  const { rows, loading } = useDbTable<StoreSettings>('storeSettings');
  const stored = rows[0]?.themeColor;
  useEffect(() => {
    if (!loading && rows.length) rememberHue(stored ?? DEFAULT_HUE);
  }, [loading, rows.length, stored]);
}

export async function setThemeColor(next: string) {
  rememberHue(next);
  const [settings] = await dbFetch<StoreSettings>('storeSettings');
  if (settings?.id)
    await dbUpdate('store_settings', settings.id, { themeColor: next });
}
