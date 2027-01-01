import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, MinusCircle, PlusCircle, Truck } from 'lucide-react';
import { usePermissions } from '@/hooks/use-permissions';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import Opname from './stock/Opname';
import StockMoves from './stock/StockMoves';
import SupplierPage from './Supplier';

const TABS = [
  { id: 'stock-in', label: 'Stok Masuk', icon: PlusCircle, module: 'stockIn' },
  { id: 'stock-out', label: 'Stok Keluar', icon: MinusCircle, module: 'stockOut' },
  { id: 'opname', label: 'Stok Opname', icon: ClipboardCheck, module: 'stockOpname' },
  { id: 'supplier', label: 'Supplier', icon: Truck, module: 'suppliers' },
] as const;

export default function Inventory() {
  const t = useT();
  const { canView } = usePermissions();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter(tab => canView(tab.module));
  const active = tabs.find(tab => tab.id === params.get('tab')) ?? tabs[0];
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Manajemen stok" className="flex gap-1 overflow-x-auto rounded-2xl bg-muted p-1.5 scrollbar-hide">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={active?.id === id} onClick={() => setParams({ tab: id })}
            className={cn('flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-medium', active?.id === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}><Icon className="size-4 shrink-0" />{t(label)}</button>
        ))}
      </div>
      {active?.id === 'stock-in' && <StockMoves key="in" kind="in" />}
      {active?.id === 'stock-out' && <StockMoves key="out" kind="out" />}
      {active?.id === 'opname' && <Opname />}
      {active?.id === 'supplier' && <SupplierPage />}
    </div>
  );
}
