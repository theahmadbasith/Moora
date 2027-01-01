import { useEffect, useMemo, useState } from 'react';
import { useOrderItems, useOrders } from '@/data/use-orders';
import {
  ingredientStock,
  salesNeededSince,
  usageOf,
  type Ingredient,
  type IngredientMove,
  type Recipe,
} from '@/domain/ingredient';
import { useDbTable } from '@/hooks/db-hooks';
import { useReadsSales } from '@/hooks/use-permissions';

/** Katalog bahan dan resep, sama untuk semua outlet. */
export function useIngredientBook() {
  const ingredients = useDbTable<Ingredient>('ingredients');
  const recipes = useDbTable<Recipe>('recipes');
  const sorted = useMemo(
    () =>
      [...ingredients.rows].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [ingredients.rows],
  );
  return {
    ingredients: sorted,
    recipes: recipes.rows,
    loading: ingredients.loading || recipes.loading,
  };
}

/** Sisa bahan di satu outlet, sudah dikurangi pemakaian dari penjualan. */
export function useIngredientStock(outletId: string) {
  const book = useIngredientBook();
  const table = useDbTable<IngredientMove>('ingredientMoves');
  const readsSales = useReadsSales();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const moves = useMemo(
    () => table.rows.filter((move) => String(move.outletId) === outletId),
    [table.rows, outletId],
  );
  // Dibulatkan ke awal hari supaya langganan pesanan tidak dibuat ulang tiap menit.
  const day = Math.floor(salesNeededSince(moves, now) / 86_400_000);
  const since = useMemo(() => new Date(day * 86_400_000), [day]);
  const { orders, loading } = useOrders({ since, outletId: outletId || null });
  const sold = useMemo(
    () => orders.filter((order) => order.status !== 'batal'),
    [orders],
  );
  const items = useOrderItems(sold);
  const stock = useMemo(() => {
    const times = new Map(
      sold.map((order) => [String(order.id), new Date(order.date).getTime()]),
    );
    const usage = usageOf(
      items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        selectedVariants: item.selectedVariants,
        at: times.get(String(item.transactionId)) ?? 0,
      })),
      book.recipes,
    );
    return ingredientStock(book.ingredients, moves, usage, now);
  }, [sold, items, book.ingredients, book.recipes, moves, now]);
  return {
    ...book,
    moves,
    stock,
    /** Tanpa hak melihat penjualan, pemakaian tidak bisa dihitung. */
    readsSales,
    loading: book.loading || table.loading || loading,
  };
}
