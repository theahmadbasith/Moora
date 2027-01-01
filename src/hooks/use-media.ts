import { useSyncExternalStore } from 'react';

/** Mengikuti media query, termasuk saat tablet diputar atau jendela diubah ukurannya. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Lebar ponsel. Panel pilihan tampil sebagai lembar bawah, bukan melayang. */
export const useIsPhone = () => useMedia('(max-width: 639px)');
