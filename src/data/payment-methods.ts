import type { PaymentMethod } from '@/hooks/db-hooks';

export const isCashMethod = (method?: PaymentMethod): boolean => /tunai|cash/i.test(`${method?.category ?? ''}`);
