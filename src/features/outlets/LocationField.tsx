import { lazy, Suspense, useState } from 'react';
import { Crosshair, Loader2, MapPin, MapPinned, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { parsePoint, type Point } from '@/domain/geo';
import {
  addressOf,
  currentLocation,
  findPlaces,
  type Place,
} from '@/lib/location';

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
  const [text, setText] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState<'lokasi' | 'cari' | 'alamat' | null>(null);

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
  const type = (next: string) => {
    setText(next);
    setPlaces(null);
    // Koordinat dan tautan Google Maps langsung dipakai tanpa menekan cari.
    const point = parsePoint(next);
    if (point) {
      onChange(point);
      setText('');
    }
  };
  const search = () => {
    if (text.trim().length > 2)
      void run('cari', async () => setPlaces(await findPlaces(text.trim())));
  };
  const choose = (place: Place) => {
    onChange(round(place.point));
    setPlaces(null);
    setText('');
  };

  return (
    <fieldset className="min-w-0 space-y-2.5">
      <legend className="mb-1.5 text-sm font-medium">Lokasi di peta</legend>
      <div className="flex gap-2">
        <SearchField
          label="Cari alamat, koordinat, atau tautan Google Maps"
          placeholder="Cari alamat atau tempel tautan Maps"
          className="flex-1"
          value={text}
          onChange={type}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              search();
            }
          }}
          end={
            <button
              type="button"
              aria-label="Cari alamat"
              disabled={!!busy}
              className="grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10"
              onClick={search}
            >
              {busy === 'cari' ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <Search className="size-5" />
              )}
            </button>
          }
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
      {places && (
        <ul
          aria-label="Hasil pencarian alamat"
          className="max-h-56 divide-y overflow-y-auto rounded-xl border bg-card"
        >
          {places.map((place) => (
            <li key={`${place.point.latitude},${place.point.longitude}`}>
              <button
                type="button"
                className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-accent"
                onClick={() => choose(place)}
              >
                <MapPin
                  aria-hidden="true"
                  className="size-[18px] shrink-0 text-primary"
                />
                <span className="min-w-0">
                  <b className="block truncate text-sm font-medium">
                    {place.name}
                  </b>
                  <span className="block truncate text-xs text-muted-foreground">
                    {place.detail}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!places.length && (
            <li className="p-4 text-center text-sm text-muted-foreground">
              Alamat tidak ditemukan. Coba nama jalan atau kelurahan.
            </li>
          )}
        </ul>
      )}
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
