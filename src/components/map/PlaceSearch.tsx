import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { SearchField } from '@/components/ui/search-field';
import { distanceText, parsePoint, type Point } from '@/domain/geo';
import type { Place } from '@/domain/place';
import { findPlaces } from '@/lib/location';
import { cn } from '@/lib/utils';

const TYPING_MS = 350;
const MIN_LETTERS = 3;

interface Props {
  label: string;
  placeholder: string;
  /** Tempat yang dekat titik ini didahulukan. */
  near?: Point | null;
  onChoose: (place: Pick<Place, 'name' | 'point'>) => void;
  className?: string;
}

/** Pencarian tempat dengan saran selagi mengetik. Koordinat dan tautan Google Maps juga diterima. */
export default function PlaceSearch({
  label,
  placeholder,
  near,
  onChoose,
  className,
}: Props) {
  const [text, setText] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const origin = useRef(near);
  origin.current = near;

  const choose = (place: Pick<Place, 'name' | 'point'>) => {
    setText('');
    setPlaces(null);
    onChoose(place);
  };
  const type = (next: string) => {
    const point = parsePoint(next);
    if (point) choose({ name: 'Titik pilihan', point });
    else setText(next);
  };

  useEffect(() => {
    const words = text.trim();
    setError('');
    if (words.length < MIN_LETTERS) {
      setPlaces(null);
      setBusy(false);
      return;
    }
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const found = await findPlaces(words, origin.current, stop.signal);
        if (!stop.signal.aborted) setPlaces(found);
      } catch (e) {
        setPlaces([]);
        setError((e as Error).message);
      } finally {
        if (!stop.signal.aborted) setBusy(false);
      }
    }, TYPING_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [text]);

  return (
    <div className={cn('min-w-0', className)}>
      <SearchField
        label={label}
        placeholder={placeholder}
        value={text}
        onChange={type}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (places?.[0]) choose(places[0]);
        }}
        end={
          busy && (
            <Loader2 className="mr-3 size-5 animate-spin text-muted-foreground" />
          )
        }
      />
      {places && (
        <ul
          aria-label="Hasil pencarian tempat"
          className="mt-2 max-h-72 divide-y overflow-y-auto overscroll-contain rounded-xl border bg-card"
        >
          {places.map((place) => (
            <li
              key={`${place.name}${place.point.latitude},${place.point.longitude}`}
            >
              <button
                type="button"
                className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-accent"
                onClick={() => choose(place)}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <MapPin aria-hidden="true" className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-semibold">
                    {place.name}
                  </b>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[place.kind, place.detail].filter(Boolean).join(', ')}
                  </span>
                </span>
                {place.distance !== undefined && (
                  <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                    {distanceText(place.distance)}
                  </span>
                )}
              </button>
            </li>
          ))}
          {!places.length && !busy && (
            <li className="p-4 text-center text-sm text-muted-foreground">
              {error ||
                'Tempat tidak ditemukan. Coba nama jalan, kelurahan, atau tempat terkenal di dekatnya.'}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
