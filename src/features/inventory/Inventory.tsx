import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  ClipboardCheck,
  MinusCircle,
  PlusCircle,
  ShoppingBasket,
  Truck,
} from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { useOutletScope } from '@/data/scope';
import { usePermissions } from '@/hooks/use-permissions';
import { useT } from '@/lib/i18n';
import Opname from './stock/Opname';
import Restock from './stock/Restock';
import StockMoves from './stock/StockMoves';
import Transfers from './stock/Transfers';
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
  {
    id: 'mutasi',
    label: 'Mutasi Outlet',
    icon: ArrowLeftRight,
    module: 'stockIn',
  },
  { id: 'supplier', label: 'Supplier', icon: Truck, module: 'suppliers' },
] as const;

export default function Inventory() {
  const t = useT();
  const { canView } = usePermissions();
  const [params, setParams] = useSearchParams();
  const scope = useOutletScope();
  // Mutasi mengubah stok dua outlet, jadi tidak tampil untuk kasir satu outlet.
  const tabs = TABS.filter(
    (tab) => canView(tab.module) && (tab.id !== 'mutasi' || !scope),
  );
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
      {active?.id === 'mutasi' && <Transfers />}
      {active?.id === 'supplier' && <SupplierPage />}
    </div>
  );
}
