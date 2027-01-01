import { Link } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import { usePermissions } from '@/hooks/use-permissions';
import type { useSelfOrderOutlet } from './use-self-order-outlet';

type State = ReturnType<typeof useSelfOrderOutlet>;

export function OutletPicker({
  state: { outlet, outlets, locked, choose },
}: {
  state: State;
}) {
  if (locked || outlets.length < 2)
    return (
      <p className="flex h-12 items-center truncate font-semibold">
        {outlet?.name}
      </p>
    );
  return (
    <SelectBox
      label="Outlet"
      value={String(outlet?.id ?? '')}
      onChange={(value) => choose(value)}
      options={optionsOf(outlets)}
    />
  );
}

export function SelfOrderOff({ hasOutlets }: { hasOutlets: boolean }) {
  const { isAdmin } = usePermissions();
  return (
    <EmptyState
      icon={Smartphone}
      title={hasOutlets ? 'Self order belum dinyalakan' : 'Belum ada outlet'}
      note={
        hasOutlets
          ? 'Nyalakan di outlet yang menerima pesanan lewat QR.'
          : 'Buat outlet dulu sebelum memakai self order.'
      }
      action={
        isAdmin && (
          <Button asChild className="h-12">
            <Link
              to={hasOutlets ? '/admin/settings?tab=fitur' : '/admin/outlets'}
            >
              {hasOutlets ? 'Buka Fitur Outlet' : 'Buka Merek & Outlet'}
            </Link>
          </Button>
        )
      }
    />
  );
}
