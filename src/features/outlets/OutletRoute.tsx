import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  ExternalLink,
  Flag,
  Loader2,
  MapPin,
  MoveUpLeft,
  MoveUpRight,
  Navigation,
  RefreshCw,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import PlaceSearch from '@/components/map/PlaceSearch';
import { PageSkeleton } from '@/components/SkeletonLoaders';
import { Button } from '@/components/ui/button';
import { Card, EmptyState } from '@/components/ui/surface';
import { directionsUrl, distanceText, pointOf } from '@/domain/geo';
import { arrivalText, durationText, type Turn } from '@/domain/route';
import { useDbTable, type Outlet } from '@/hooks/db-hooks';
import { useScreenAwake } from '@/lib/awake';
import { openExternal } from '@/lib/native';
import { cn } from '@/lib/utils';
import { useRoute } from './use-route';

const MapView = lazy(() => import('@/components/map/MapView'));

const ICONS: Record<Turn, LucideIcon> = {
  lurus: ArrowUp,
  kiri: CornerUpLeft,
  kanan: CornerUpRight,
  'serong-kiri': MoveUpLeft,
  'serong-kanan': MoveUpRight,
  'tajam-kiri': CornerUpLeft,
  'tajam-kanan': CornerUpRight,
  'putar-balik': Undo2,
  bundaran: RefreshCw,
  mulai: Navigation,
  tiba: Flag,
};
const meters = (value: number) => distanceText(value / 1000);

/** Rute ke satu outlet di dalam aplikasi, lengkap dengan panduan belokan selama perjalanan. */
export default function OutletRoute() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { rows, loading: reading } = useDbTable<Outlet>('outlets');
  const outlet = rows.find((row) => String(row.id) === id);
  const latitude = outlet?.latitude;
  const longitude = outlet?.longitude;
  const target = useMemo(
    () => pointOf({ latitude, longitude }),
    [latitude, longitude],
  );
  const trip = useRoute(target);
  const { route, routes, driving, progress, origin, fix } = trip;
  const [follow, setFollow] = useState(true);
  useScreenAwake(driving);
  useEffect(() => {
    if (driving) setFollow(true);
  }, [driving]);

  const lines = useMemo(
    () =>
      route
        ? [
            route.points,
            ...(driving
              ? []
              : routes
                  .filter((other) => other !== route)
                  .map((other) => other.points)),
          ]
        : [],
    [route, routes, driving],
  );
  const pins = useMemo(
    () =>
      outlet && target
        ? [
            { id: 'tujuan', name: outlet.name, point: target },
            ...(origin && !origin.live
              ? [{ id: 'awal', name: origin.name, point: origin.point }]
              : []),
          ]
        : [],
    [outlet, target, origin],
  );

  if (reading) return <PageSkeleton />;
  if (!outlet || !target)
    return (
      <EmptyState
        icon={MapPin}
        title="Lokasi outlet belum diatur"
        note="Buka outletnya, lalu taruh penandanya di peta."
        action={
          <Button className="h-12" onClick={() => navigate('/admin/outlets')}>
            Kembali ke outlet
          </Button>
        }
      />
    );

  const left = progress?.duration ?? route?.duration ?? 0;
  const NextIcon = progress ? ICONS[progress.next.turn] : ArrowUp;
  const upcoming =
    route?.steps.filter((step) => !progress || step.at >= progress.next.at) ??
    [];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Kembali"
          className="grid size-11 shrink-0 place-items-center rounded-xl border bg-card hover:bg-accent"
          onClick={() => navigate('/admin/outlets')}
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold leading-tight">
            Rute ke {outlet.name}
          </h2>
          <p className="truncate text-sm text-muted-foreground">
            {outlet.address || 'Alamat belum diisi'}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="relative lg:order-2">
          {driving && progress && (
            <div
              role="status"
              className="brand-surface absolute inset-x-3 top-3 z-10 flex items-center gap-3.5 rounded-2xl p-3.5 pr-4 text-white shadow-modal"
            >
              <NextIcon aria-hidden="true" className="size-9 shrink-0" />
              <div className="min-w-0">
                <p className="text-xl font-bold leading-tight tabular-nums">
                  {progress.arrived ? 'Sudah sampai' : meters(progress.toNext)}
                </p>
                <p className="line-clamp-2 text-sm leading-snug">
                  {progress.offRoute
                    ? 'Mencari rute baru dari posisi Anda'
                    : progress.next.text}
                </p>
              </div>
            </div>
          )}
          <Suspense
            fallback={
              <div className="h-[46dvh] animate-pulse rounded-2xl bg-muted lg:h-[70dvh]" />
            }
          >
            <MapView
              className={cn(
                'lg:h-[calc(100dvh-13rem)]',
                // Tombol zoom turun supaya tidak tertutup panel belokan.
                driving
                  ? 'h-[62dvh] [&_.maplibregl-ctrl-top-right]:top-28'
                  : 'h-[42dvh]',
              )}
              pins={pins}
              me={fix}
              routes={lines}
              follow={driving && follow}
              onDrag={() => setFollow(false)}
            />
          </Suspense>
          {driving && !follow && (
            <Button
              className="absolute bottom-4 left-4 h-11 shadow-modal"
              onClick={() => setFollow(true)}
            >
              <Crosshair />
              Ikuti posisi saya
            </Button>
          )}
        </div>

        <Card className="lg:order-1">
          {!driving && (
            <div className="space-y-2 border-b p-4">
              <p className="text-sm">
                <span className="text-muted-foreground">Dari </span>
                <b className="font-semibold">
                  {origin?.name ?? 'posisi belum diketahui'}
                </b>
              </p>
              <div className="flex gap-2">
                <PlaceSearch
                  label="Cari titik berangkat"
                  placeholder="Berangkat dari tempat lain"
                  className="flex-1"
                  near={target}
                  onChoose={(place) => trip.start({ ...place, live: false })}
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0 rounded-xl"
                  aria-label="Berangkat dari lokasi saya"
                  disabled={trip.loading}
                  onClick={() => void trip.locate()}
                >
                  <Crosshair />
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-3 p-4">
            {trip.error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {trip.error}
              </p>
            )}
            {trip.loading && !route && (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Loader2 className="size-4 animate-spin" />
                Mencari rute tercepat
              </p>
            )}
            {route && (
              <div>
                <p className="text-2xl font-bold leading-tight tabular-nums">
                  {progress?.arrived ? 'Sudah sampai' : durationText(left)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {meters(progress?.distance ?? route.distance)}, tiba sekitar{' '}
                  {arrivalText(left)}
                </p>
              </div>
            )}
            {!driving && routes.length > 1 && (
              <div
                role="group"
                aria-label="Pilihan rute"
                className="grid grid-cols-2 gap-2"
              >
                {routes.map((other, index) => (
                  <button
                    key={other.distance}
                    type="button"
                    aria-pressed={index === trip.chosen}
                    onClick={() => trip.choose(index)}
                    className={cn(
                      'rounded-xl border p-3 text-left text-sm',
                      index === trip.chosen
                        ? 'border-primary bg-primary/5 text-primary'
                        : 'hover:bg-accent',
                    )}
                  >
                    <b className="block font-semibold">
                      {durationText(other.duration)}
                    </b>
                    {meters(other.distance)}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-2">
              {driving ? (
                <Button
                  variant="outline"
                  className="h-12"
                  onClick={() => trip.stop()}
                >
                  Akhiri panduan
                </Button>
              ) : (
                origin?.live && (
                  <Button
                    className="h-12"
                    disabled={!route}
                    onClick={() => trip.drive()}
                  >
                    <Navigation />
                    Mulai panduan
                  </Button>
                )
              )}
              <Button
                variant="outline"
                className="h-12"
                onClick={() => void openExternal(directionsUrl(target))}
              >
                <ExternalLink />
                Buka di Google Maps
              </Button>
            </div>
          </div>

          {upcoming.length > 0 && (
            <ol
              aria-label="Petunjuk jalan"
              className="divide-y border-t lg:max-h-[42dvh] lg:overflow-y-auto"
            >
              {upcoming.map((step) => {
                const Icon = ICONS[step.turn];
                return (
                  <li
                    key={`${step.at}${step.turn}`}
                    className="flex items-center gap-3.5 px-4 py-3"
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-primary"
                    />
                    <span className="min-w-0 flex-1 text-sm leading-snug">
                      {step.text}
                    </span>
                    {step.distance > 0 && (
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                        {meters(step.distance)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <p className="border-t px-4 py-3 text-xs leading-snug text-muted-foreground">
            Waktu tempuh dihitung untuk mobil tanpa memperhitungkan kemacetan.
            Peta dan rute dari OpenStreetMap.
          </p>
        </Card>
      </div>
    </div>
  );
}
