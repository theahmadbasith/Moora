import { useMemo } from 'react';
import { useDbQuery, type PaymentMethod } from '@/hooks/db-hooks';
import { CASH } from './payment-methods';

/** Metode yang aktif menurut urutan di Pengaturan, paling sedikit Tunai. */
export function usePaymentMethods(): PaymentMethod[] {
  const rows = useDbQuery<PaymentMethod>('paymentMethods');
  return useMemo(() => {
    const active = rows
      .filter((m) => (m as { isActive?: boolean }).isActive !== false)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
    return active.length ? active : [CASH];
  }, [rows]);
}
