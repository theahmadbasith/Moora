import { useState } from 'react';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { useOutletScope } from '@/data/scope';
import { useStock } from '@/data/stock';
import type { Outlet } from '@/hooks/db-hooks';

/** Outlet yang stoknya sedang diatur. Kasir terkunci di outletnya sendiri. */
export function useStockOutlet() {
  const scope = useOutletScope();
  const [chosen, setChosen] = useState(
    () => localStorage.getItem('moora_active_outlet_id') ?? '',
  );
  const all = useStock().outlets;
  const active = all.filter((o) => o.isActive !== false);
  const outlet =
    active.find((o) => String(o.id) === (scope ?? chosen)) ?? active[0];
  const stock = useStock(outlet ? String(outlet.id) : undefined);
  const choose = (id: string) => {
    localStorage.setItem('moora_active_outlet_id', id);
    setChosen(id);
  };
  return {
    outlet,
    outlets: active,
    locked: !!scope,
    choose,
    products: stock.products.filter((p) => p.trackStock !== false),
    place: stock.place,
  };
}

export function OutletSelect({
  outlets,
  outlet,
  locked,
  onChoose,
}: {
  outlets: Outlet[];
  outlet?: Outlet;
  locked: boolean;
  onChoose: (id: string) => void;
}) {
  if (locked || outlets.length < 2)
    return (
      <p className="flex h-11 items-center text-sm font-semibold">
        {outlet?.name}
      </p>
    );
  return (
    <SelectBox
      label="Outlet"
      value={String(outlet?.id ?? '')}
      onChange={(value) => onChoose(value)}
      options={optionsOf(outlets)}
    />
  );
}
