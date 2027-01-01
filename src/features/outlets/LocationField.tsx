import { lazy, Suspense, useState } from 'react';
import { Crosshair, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parsePoint, type Point } from '@/domain/geo';

const OutletMap = lazy(() => import('./OutletMap'));

export default function LocationField({ name, value, onChange }: { name: string; value: Point | null; onChange: (p: Point | null) => void }) {
  const [text, setText] = useState('');
  const [finding, setFinding] = useState(false);
  const round = (p: Point) => onChange({ latitude: Number(p.latitude.toFixed(6)), longitude: Number(p.longitude.toFixed(6)) });
  const paste = (next: string) => {
    setText(next);
    const point = parsePoint(next);
    if (point) { onChange(point); setText(''); }
  };
  const locate = () => {
    if (!navigator.geolocation) { toast.error('Perangkat ini tidak punya layanan lokasi.'); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      at => { setFinding(false); round(at.coords); },
      e => { setFinding(false); toast.error(e.code === e.PERMISSION_DENIED ? 'Izin lokasi ditolak. Aktifkan di pengaturan perangkat.' : 'Lokasi belum ditemukan. Geser penanda di peta.'); },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  return (
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className="mb-2 text-sm font-medium">Lokasi di peta</legend>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}><OutletMap pins={value ? [{ id: 'outlet', name: name || 'Outlet', point: value }] : []} onPick={round} /></Suspense>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={finding} onClick={locate}>{finding ? <Loader2 className="animate-spin" /> : <Crosshair />}Lokasi saya</Button>
        <div className="min-w-52 flex-1"><Label htmlFor="lokasi-teks" className="sr-only">Koordinat atau tautan Google Maps</Label><Input id="lokasi-teks" className="h-11" placeholder="Tempel koordinat atau tautan Google Maps" value={text} onChange={e => paste(e.target.value)} /></div>
        {value && <Button type="button" variant="ghost" className="h-11" onClick={() => onChange(null)}><X />Hapus lokasi</Button>}
      </div>
      <p className="text-sm text-muted-foreground">{value ? `${value.latitude}, ${value.longitude}. Geser penanda untuk membetulkan.` : text ? 'Koordinat belum terbaca. Salin dari Google Maps, misalnya -7.4706, 110.2178.' : 'Ketuk peta untuk menaruh penanda. Pelanggan self order melihat lokasi ini.'}</p>
    </fieldset>
  );
}
