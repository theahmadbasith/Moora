import { useSearchParams } from 'react-router-dom';
import {
  ClipboardCheck,
  MinusCircle,
  PlusCircle,
  ShoppingBasket,
  Truck,
} from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { usePermissions } from '@/hooks/use-permissions';
import { useT } from '@/lib/i18n';
import Opname from './stock/Opname';
import Restock from './stock/Restock';
import StockMoves from './stock/StockMoves';
import SupplierPage from './Supplier';

const TABS = [
  { id: 'stock-in', label: 'Stok Masuk', icon: PlusCircle, module: 'stockIn' },
  {
    id: 'stock-out',
    label: 'Stok Keluar',
    icon: MinusCircle,
    module: 'stockOut',
  },
  {
    id: 'opname',
    label: 'Stok Opname',
    icon: ClipboardCheck,
    module: 'stockOpname',
  },
  {
    id: 'belanja',
    label: 'Belanja',
    icon: ShoppingBasket,
    module: 'stockIn',
  },
  { id: 'supplier', label: 'Supplier', icon: Truck, module: 'suppliers' },
] as const;

export default function Inventory() {
  const t = useT();
  const { canView } = usePermissions();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter((tab) => canView(tab.module));
  const active = tabs.find((tab) => tab.id === params.get('tab')) ?? tabs[0];
  return (
    <div className="space-y-4 pb-10">
      <Segmented
        as="tab"
        fill
        label="Manajemen stok"
        value={active?.id ?? 'stock-in'}
        onChange={(id) => setParams({ tab: id })}
        options={tabs.map(({ id, label, icon: Icon }) => ({
          value: id,
          label: t(label),
          icon: <Icon />,
        }))}
      />
      {active?.id === 'stock-in' && <StockMoves key="in" kind="in" />}
      {active?.id === 'stock-out' && <StockMoves key="out" kind="out" />}
      {active?.id === 'opname' && <Opname />}
      {active?.id === 'belanja' && <Restock />}
      {active?.id === 'supplier' && <SupplierPage />}
    </div>
  );
}
