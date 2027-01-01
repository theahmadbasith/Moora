import { useSearchParams } from 'react-router-dom';
import { History, Milk, ScrollText, Store } from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/surface';
import { useDbQuery, type Product } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { useT } from '@/lib/i18n';
import { OutletSelect, useStockOutlet } from '../stock/use-stock-outlet';
import MoveHistory from './MoveHistory';
import Recipes from './Recipes';
import StockList from './StockList';
import { useIngredientStock } from './use-ingredients';

const TABS = [
  { id: 'bahan', label: 'Bahan', icon: Milk },
  { id: 'resep', label: 'Resep', icon: ScrollText },
  { id: 'catatan', label: 'Catatan', icon: History },
] as const;

/** Bahan baku dan resep: biaya tiap menu dan sisa bahan di tiap outlet. */
export default function Ingredients() {
  const t = useT();
  const { canEdit } = usePermissions();
  const [params, setParams] = useSearchParams();
  const active = TABS.find((tab) => tab.id === params.get('tab')) ?? TABS[0];
  const { outlet, outlets, locked, choose } = useStockOutlet();
  const place = { id: String(outlet?.id ?? ''), name: outlet?.name ?? '' };
  const book = useIngredientStock(place.id);
  const products = useDbQuery<Product>('products');

  if (!outlet && !book.loading)
    return (
      <EmptyState
        icon={Store}
        title="Belum ada outlet"
        note="Sisa bahan dicatat per outlet. Buat outletnya dulu."
      />
    );
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          as="tab"
          fill
          className="max-sm:w-full sm:w-fit"
          label="Bahan dan resep"
          value={active.id}
          onChange={(tab) => setParams({ tab })}
          options={TABS.map(({ id, label, icon: Icon }) => ({
            value: id,
            label: t(label),
            icon: <Icon />,
          }))}
        />
        <div className="max-sm:w-full sm:ml-auto sm:min-w-52">
          <OutletSelect
            outlets={outlets}
            outlet={outlet}
            locked={locked}
            onChoose={choose}
          />
        </div>
      </div>
      {book.loading ? (
        <div
          role="status"
          aria-label="Menghitung sisa bahan"
          className="h-72 animate-pulse rounded-2xl bg-muted"
        />
      ) : active.id === 'bahan' ? (
        <StockList
          stock={book.stock}
          recipes={book.recipes}
          outlet={place}
          edit={canEdit('stockIn')}
          readsSales={book.readsSales}
        />
      ) : active.id === 'resep' ? (
        <Recipes
          products={products}
          ingredients={book.ingredients}
          recipes={book.recipes}
          stock={book.stock}
          edit={canEdit('products')}
        />
      ) : (
        <MoveHistory
          moves={book.moves}
          ingredients={book.ingredients}
          edit={canEdit('stockIn')}
        />
      )}
    </div>
  );
}
