import { useEffect } from 'react';

/** Layar kasir dan dapur tidak padam selama aplikasi terbuka. WebView Android memakai jalur native. */
export function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const bridge = window.MooraNative;
    if (bridge?.keepAwake) {
      bridge.keepAwake(true);
      return () => bridge.keepAwake!(false);
    }
    let lock: WakeLockSentinel | undefined;
    let alive = true;
    // Kunci layar dilepas browser setiap kali halaman disembunyikan, jadi diminta lagi saat kembali.
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then(
        (l) => {
          if (alive) lock = l;
          else void l.release();
        },
        () => {},
      );
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
