import { useCallback, useEffect, useRef, useState } from 'react';
import type { Point } from '@/domain/geo';
import { progressOf, type Progress, type Route } from '@/domain/route';
import {
  currentLocation,
  findRoutes,
  watchLocation,
  type Fix,
} from '@/lib/location';

export interface Origin {
  name: string;
  point: Point;
  /** Titik awalnya posisi perangkat ini, jadi perjalanannya bisa dipandu. */
  live: boolean;
}
/** Layanan rutenya dipakai bersama seluruh dunia, jadi tidak ditanyai setiap GPS bergeser. */
const REROUTE_MS = 15_000;
/** Satu posisi melenceng bisa pantulan sinyal gedung; rute dihitung ulang setelah terulang. */
const OFF_ROUTE_COUNT = 3;

export function useRoute(to: Point | null) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [chosen, setChosen] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fix, setFix] = useState<Fix | null>(null);
  const [driving, setDriving] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const request = useRef<AbortController>();
  const lastAsk = useRef(0);
  const strayed = useRef(0);
  const target = useRef(to);
  target.current = to;
  const route = routes[chosen] as Route | undefined;
  const active = useRef(route);
  active.current = route;

  const load = useCallback(async (from: Point, quiet = false) => {
    if (!target.current) return;
    request.current?.abort();
    const control = new AbortController();
    request.current = control;
    lastAsk.current = Date.now();
    setLoading(true);
    if (!quiet) setError('');
    try {
      const found = await findRoutes(from, target.current, control.signal);
      if (control.signal.aborted) return;
      setRoutes(found);
      setChosen(0);
      strayed.current = 0;
    } catch (e) {
      // Saat di jalan, rute lama tetap lebih berguna daripada pesan kesalahan.
      if (!quiet && !control.signal.aborted) {
        setRoutes([]);
        setError((e as Error).message);
      }
    } finally {
      if (!control.signal.aborted) setLoading(false);
    }
  }, []);

  const start = useCallback(
    (next: Origin) => {
      setOrigin(next);
      void load(next.point);
    },
    [load],
  );
  const locate = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const point = await currentLocation();
      setFix(point);
      start({ name: 'Lokasi saya', point, live: true });
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }, [start]);

  const ready = !!to;
  useEffect(() => {
    if (ready) void locate();
    return () => request.current?.abort();
  }, [ready, locate]);

  useEffect(() => {
    if (!driving) return;
    return watchLocation(
      (next) => {
        setFix(next);
        if (!active.current) return;
        const now = progressOf(active.current, next);
        setProgress(now);
        strayed.current = now.offRoute ? strayed.current + 1 : 0;
        if (
          strayed.current >= OFF_ROUTE_COUNT &&
          Date.now() - lastAsk.current > REROUTE_MS
        )
          void load(next, true);
      },
      (e) => {
        setError(e.message);
        setDriving(false);
      },
    );
  }, [driving, load]);

  return {
    origin,
    routes,
    route,
    chosen,
    choose: setChosen,
    loading,
    error,
    fix,
    driving,
    progress,
    start,
    locate,
    drive: () => {
      setProgress(fix && route ? progressOf(route, fix) : null);
      setDriving(true);
    },
    stop: () => {
      setDriving(false);
      setProgress(null);
    },
  };
}
