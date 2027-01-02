import { lazy, Suspense, useState } from 'react';
import { Crosshair, Loader2, MapPinned, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import PlaceSearch from '@/components/map/PlaceSearch';
import type { Point } from '@/domain/geo';
import { addressOf, currentLocation } from '@/lib/location';

const MapView = lazy(() => import('@/components/map/MapView'));
const round = (point: Point): Point => ({
  latitude: Number(point.latitude.toFixed(6)),
  longitude: Number(point.longitude.toFixed(6)),
});

interface Props {
  name: string;
  value: Point | null;
  onChange: (point: Point | null) => void;
  /** Mengisi alamat dari titik di peta. */ onAddress?: (
    address: string,
  ) => void;
}

export default function LocationField({
  name,
  value,
  onChange,
  onAddress,
}: Props) {
  const [busy, setBusy] = useState<'lokasi' | 'alamat' | null>(null);

  const run = async (
    kind: NonNullable<typeof busy>,
    work: () => Promise<void>,
  ) => {
    setBusy(kind);
    try {
      await work();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <fieldset className="min-w-0 space-y-2.5">
      <legend className="mb-1.5 text-sm font-medium">Lokasi di peta</legend>
      <div className="flex gap-2">
        <PlaceSearch
          label="Cari tempat, alamat, koordinat, atau tautan Google Maps"
          placeholder="Cari tempat atau alamat"
          className="flex-1"
          near={value}
          onChoose={(place) => onChange(round(place.point))}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-12 shrink-0 rounded-xl"
          aria-label="Lokasi saya"
          disabled={!!busy}
          onClick={() =>
            void run('lokasi', async () =>
              onChange(round(await currentLocation())),
            )
          }
        >
          {busy === 'lokasi' ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Crosshair />
          )}
        </Button>
      </div>
      <Suspense
        fallback={<div className="h-72 animate-pulse rounded-2xl bg-muted" />}
      >
        <MapView
          pins={
            value
              ? [{ id: 'outlet', name: name || 'Outlet', point: value }]
              : []
          }
          onPick={(point) => onChange(round(point))}
        />
      </Suspense>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-40 flex-1 text-sm text-muted-foreground">
          {value
            ? `${value.latitude}, ${value.longitude}. Geser penanda untuk membetulkan.`
            : 'Ketuk peta untuk menaruh penanda.'}
        </p>
        {value && onAddress && (
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={!!busy}
            onClick={() =>
              void run('alamat', async () => onAddress(await addressOf(value)))
            }
          >
            {busy === 'alamat' ? (
              <Loader2 className="animate-spin" />
            ) : (
              <MapPinned />
            )}
            Isi alamat
          </Button>
        )}
        {value && (
          <Button
            type="button"
            variant="ghost"
            className="h-10 text-destructive hover:text-destructive"
            onClick={() => onChange(null)}
          >
            <X />
            Hapus
          </Button>
        )}
      </div>
    </fieldset>
  );
}
