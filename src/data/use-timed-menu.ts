import { useEffect, useMemo, useState } from 'react';
import { applyPriceRules, type PriceRule } from '@/domain/price-rule';
import { useDbQuery, type Product } from '@/hooks/db-hooks';

/** Waktu sekarang, diperbarui tiap pergantian menit supaya harga berganti tepat waktu. */
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setTimeout(
      () => setNow(Date.now()),
      60_000 - (Date.now() % 60_000) + 50,
    );
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}

/** Menu dengan harga berdasarkan waktu yang sedang berlaku. */
export function useTimedMenu(menu: Product[], outletId: string): Product[] {
  const rules = useDbQuery<PriceRule>('priceRules');
  const now = useMinute();
  return useMemo(
    () => applyPriceRules(menu, rules, outletId, new Date(now)),
    [menu, rules, outletId, now],
  );
}
