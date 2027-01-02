import { Link } from 'react-router-dom';
import { ExternalLink, Navigation, Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { directionsUrl, pointOf } from '@/domain/geo';
import type { Outlet } from '@/hooks/db-hooks';
import { openExternal } from '@/lib/native';

/** Outlet yang ditekan di peta: rute di aplikasi, buka Google Maps, atau atur. */
export default function PickedOutlet({
  outlet,
  onEdit,
  onClose,
}: {
  outlet: Outlet;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const point = pointOf(outlet);
  if (!point) return null;
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{outlet.name}</h2>
          <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
            {outlet.address || 'Alamat belum diisi'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup"
          className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
          onClick={onClose}
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="mt-3 grid gap-2 sm:flex">
        <Button asChild className="h-12">
          <Link to={`/admin/outlets/${outlet.id}/rute`}>
            <Navigation />
            Lihat rute
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-12"
          onClick={() => void openExternal(directionsUrl(point))}
        >
          <ExternalLink />
          Google Maps
        </Button>
        {onEdit && (
          <Button variant="outline" className="h-12" onClick={onEdit}>
            <Settings2 />
            Atur outlet
          </Button>
        )}
      </div>
    </Card>
  );
}
