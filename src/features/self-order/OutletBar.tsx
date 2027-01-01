import { Link } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { usePermissions } from '@/hooks/use-permissions';
import type { useSelfOrderOutlet } from './use-self-order-outlet';

type State = ReturnType<typeof useSelfOrderOutlet>;

export function OutletPicker({ state: { outlet, outlets, locked, choose } }: { state: State }) {
  if (locked || outlets.length < 2) return <p className="text-sm font-semibold">{outlet?.name}</p>;
  return (
    <SelectBox label="Outlet" value={String(outlet?.id ?? '')} onChange={value => choose(value)} options={optionsOf(outlets)} />
  );
}

export function SelfOrderOff({ hasOutlets }: { hasOutlets: boolean }) {
  const { isAdmin } = usePermissions();
  return (
    <div className="rounded-2xl border border-dashed p-12 text-center">
      <Smartphone className="mx-auto mb-3 size-10 text-muted-foreground" />
      <p className="font-semibold">{hasOutlets ? 'Self Order belum dinyalakan' : 'Belum ada outlet'}</p>
      <p className="mb-4 text-sm text-muted-foreground">{hasOutlets ? 'Nyalakan di outlet yang menerima pesanan lewat QR.' : 'Buat outlet dulu sebelum memakai self order.'}</p>
      {isAdmin && <Button asChild className="h-11"><Link to={hasOutlets ? '/admin/settings?tab=fitur' : '/admin/outlets'}>{hasOutlets ? 'Buka Fitur Outlet' : 'Buka Merek & Outlet'}</Link></Button>}
    </div>
  );
}
