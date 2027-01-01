import { useMemo, useState } from 'react';
import { BookOpen, ChevronRight, ScrollText } from 'lucide-react';
import ProductPhoto from '@/components/ProductPhoto';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import {
  costLevel,
  costShare,
  portionsLeft,
  recipeCost,
  type CostLevel,
  type Ingredient,
  type IngredientStock,
  type Recipe,
} from '@/domain/ingredient';
import { useDbQuery, type Category, type Product } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import RecipeEditor from './RecipeEditor';

const TONE: Record<CostLevel, Tone> = {
  sehat: 'hijau',
  tinggi: 'kuning',
  rugi: 'merah',
};
type Show = 'semua' | 'ada' | 'belum';

interface Props {
  products: Product[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  stock: IngredientStock[];
  edit: boolean;
}

/** Resep tiap menu: bahan, biaya per porsi, dan sisa porsi yang masih bisa dibuat. */
export default function Recipes({
  products,
  ingredients,
  recipes,
  stock,
  edit,
}: Props) {
  const categories = useDbQuery<Category>('categories');
  const [text, setText] = useState('');
  const [show, setShow] = useState<Show>('semua');
  const [open, setOpen] = useState<Product | null>(null);
  const byProduct = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes],
  );
  const has = (product: Product) =>
    !!byProduct.get(String(product.id))?.items.length;
  const made = products.filter(has).length;
  const word = text.trim().toLowerCase();
  const list = products
    .filter(
      (product) =>
        (show === 'semua' || has(product) === (show === 'ada')) &&
        (!word || product.name.toLowerCase().includes(word)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));

  if (!ingredients.length)
    return (
      <EmptyState
        icon={ScrollText}
        title="Tambahkan bahan dulu"
        note="Resep disusun dari daftar bahan, misalnya biji kopi dan susu."
      />
    );
  return (
    <div className="space-y-4">
      <SearchField
        label="Cari menu"
        placeholder="Cari menu"
        value={text}
        onChange={setText}
      />
      <Segmented
        label="Menu yang ditampilkan"
        value={show}
        onChange={setShow}
        options={[
          { value: 'semua', label: 'Semua', count: products.length },
          { value: 'ada', label: 'Ada resep', count: made },
          {
            value: 'belum',
            label: 'Belum ada',
            count: products.length - made,
          },
        ]}
      />
      {!list.length ? (
        <EmptyState
          icon={BookOpen}
          title="Menu tidak ditemukan"
          note="Coba nama lain atau tampilkan semua menu."
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {list.map((product) => {
              const recipe = byProduct.get(String(product.id));
              return (
                <li key={String(product.id)}>
                  <RecipeRow
                    product={product}
                    category={categories.find(
                      (entry) =>
                        String(entry.id) === String(product.categoryId),
                    )}
                    recipe={recipe?.items.length ? recipe : undefined}
                    ingredients={ingredients}
                    stock={stock}
                    onOpen={() => setOpen(product)}
                  />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {open && (
        <RecipeEditor
          product={open}
          recipe={byProduct.get(String(open.id))}
          ingredients={ingredients}
          edit={edit}
          others={products.filter(
            (product) => has(product) && product.id !== open.id,
          )}
          recipes={recipes}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function RecipeRow({
  product,
  category,
  recipe,
  ingredients,
  stock,
  onOpen,
}: {
  product: Product;
  category?: Category;
  recipe?: Recipe;
  ingredients: Ingredient[];
  stock: IngredientStock[];
  onOpen: () => void;
}) {
  const { cost, missing } = recipeCost(recipe?.items ?? [], ingredients);
  const share = costShare(cost, product.price);
  const left = recipe && portionsLeft(recipe, stock);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3.5 p-3 text-left transition-colors hover:bg-accent sm:px-4"
    >
      <ProductPhoto
        photo={product.photo}
        category={category}
        className="size-14 shrink-0 rounded-xl"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{product.name}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {!recipe
            ? 'Belum ada resep'
            : left
              ? left.portions > 0
                ? `Cukup ${left.portions.toLocaleString('id-ID')} porsi, dibatasi ${left.limit.name}`
                : `${left.limit.name} tidak cukup`
              : `${recipe.items.length} bahan`}
        </span>
      </span>
      {recipe && (
        <span className="shrink-0 text-right">
          <b className="block text-sm tabular-nums">{rp(cost)}</b>
          <StatusPill
            className="mt-1"
            tone={missing ? 'kuning' : TONE[costLevel(share)]}
          >
            {missing
              ? 'Bahan hilang'
              : share === null
                ? 'Tanpa harga'
                : `${Math.round(share * 100)}% harga`}
          </StatusPill>
        </span>
      )}
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
    </button>
  );
}
