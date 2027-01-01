import { deviceCode } from '@/lib/device-code';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '@/lib/firebase';
import { toDb } from '@/hooks/db-hooks';
import { readSession } from '@/hooks/use-permissions';
import { jakartaDate } from '@/domain/dates';
import { buildReceiptNumber } from '@/domain/order';
import { nextStage, SELF_ORDER } from '@/domain/kitchen';
import { queueNumber } from '@/domain/service-mode';
import { selfOrderUrl } from '@/domain/tables';
import { saveOrder, voidOrder, type OrderDoc, type OrderItem } from './orders';
import { fetchLegacyItems, rawOrders } from './use-orders';

const REJECTED_KEY = 'moora_rejected_orders';
export interface RejectedOrder {
  order: OrderDoc;
  error: string;
  at: string;
}

export function readRejectedOrders(): RejectedOrder[] {
  try {
    return JSON.parse(localStorage.getItem(REJECTED_KEY) || '[]');
  } catch {
    return [];
  }
}
export function clearRejectedOrder(orderId: string) {
  localStorage.setItem(
    REJECTED_KEY,
    JSON.stringify(readRejectedOrders().filter((r) => r.order.id !== orderId)),
  );
  window.dispatchEvent(new Event('moora-rejected-orders'));
}
function keepRejected(order: OrderDoc, error: unknown) {
  const entry = {
    order,
    error: (error as Error)?.message ?? String(error),
    at: new Date().toISOString(),
  };
  localStorage.setItem(
    REJECTED_KEY,
    JSON.stringify([...readRejectedOrders(), entry]),
  );
  window.dispatchEvent(new Event('moora-rejected-orders'));
  toast.error(`Pesanan ${order.receipt_number ?? order.id} ditolak server`, {
    description:
      'Data disimpan di perangkat ini. Hubungi admin sebelum menghapus aplikasi.',
    duration: Infinity,
  });
}

function nextReceiptNumber(outletCode: string): string {
  const day = jakartaDate();
  const [savedDay, n] = (localStorage.getItem('moora_receipt_seq') || '').split(
    '|',
  );
  const sequence = savedDay === day ? Number(n) + 1 : 1;
  localStorage.setItem('moora_receipt_seq', `${day}|${sequence}`);
  return buildReceiptNumber({ outletCode, deviceCode: deviceCode(), sequence });
}

const stockMode = new Map<string, boolean>();
async function usesOutletStock(outletId: string): Promise<boolean> {
  if (stockMode.get(outletId)) return true;
  const snap = await getDocs(
    query(
      collection(db, 'outlet_products'),
      where('outlet_id', '==', outletId),
      limit(1),
    ),
  );
  stockMode.set(outletId, !snap.empty);
  return !snap.empty;
}

async function current(id: string): Promise<OrderDoc> {
  const cached = rawOrders.get(id);
  const row =
    cached ??
    ({ ...(await getDoc(doc(db, 'transactions', id))).data(), id } as OrderDoc);
  if (!row.status) throw new Error('Pesanan tidak ditemukan.');
  const base = {
    ...row,
    business_date: row.business_date ?? jakartaDate(row.date as string),
  };
  if (Array.isArray(row.items)) return base;
  const legacy = (await fetchLegacyItems([id])).get(id) ?? [];
  return {
    ...base,
    items: legacy.map(({ id: _id, transaction_id: _tx, ...r }) => ({
      ...r,
      product_id: String(r.product_id),
    })) as OrderItem[],
  };
}

export async function createOrder(
  fields: Record<string, unknown>,
  items: OrderItem[],
  outlet: { id: string; code?: string; name: string; brandId?: string | null },
) {
  const session = readSession();
  const receipt = nextReceiptNumber(outlet.code || outlet.name.slice(0, 3));
  const { order, result } = await saveOrder(
    db,
    {
      order: {
        ...(toDb(fields) as object),
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        receipt_number: receipt,
        queue_number: queueNumber(receipt),
        outlet_id: outlet.id,
        outlet_name: outlet.name,
        brand_id: outlet.brandId ?? null,
        cashier_id: session.uid ?? null,
        cashier_name: session.name || session.username || 'Kasir',
        items,
      } as any,
      usesOutletStock: await usesOutletStock(outlet.id),
    },
    keepRejected,
  );
  if (result === 'queued')
    toast.info('Pesanan tersimpan di perangkat dan akan dikirim saat online.');
  return order;
}

export async function updateOrder(
  id: string | number,
  patch: Record<string, unknown>,
  items?: OrderItem[],
) {
  const previous = await current(String(id));
  const { order } = await saveOrder(
    db,
    {
      order: {
        ...previous,
        ...(toDb(patch) as object),
        ...(items ? { items } : {}),
      },
      previous,
      usesOutletStock: await usesOutletStock(previous.outlet_id),
    },
    keepRejected,
  );
  return order;
}

/** Meminta server self order mengabari pelanggan. Server memeriksa sendiri bahwa pesanannya memang siap. */
async function tellCustomer(id: string) {
  try {
    const store = (
      await getDocs(query(collection(db, 'store_settings'), limit(1)))
    ).docs[0]?.data();
    const url = new URL('/api/ready', selfOrderUrl(store?.customer_url, ''));
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
  } catch (e) {
    console.warn('[self order] kabar ke pelanggan gagal:', e);
  }
}

/** Memajukan pesanan satu tahap di dapur, atau langsung ke tahap tertentu. */
export async function advanceOrder(id: string | number, to?: string) {
  const previous = await current(String(id));
  const stage = to ?? nextStage(previous.kitchen_status as string | null);
  if (!stage) throw new Error('Pesanan ini sudah selesai.');
  await updateOrder(id, {
    kitchen_status: stage,
    kitchen_at: new Date().toISOString(),
  });
  if (stage === 'siap' && previous.source === SELF_ORDER)
    void tellCustomer(String(id));
  return stage;
}

export async function cancelOrder(id: string | number, reason: string) {
  const previous = await current(String(id));
  const session = readSession();
  const { order } = await voidOrder(
    db,
    previous,
    {
      reason,
      by: session.name || session.username || '-',
      usesOutletStock: await usesOutletStock(previous.outlet_id),
    },
    keepRejected,
  );
  return order;
}
