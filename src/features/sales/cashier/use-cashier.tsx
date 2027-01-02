import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { toast } from 'sonner';
import {
  fromDb,
  useDbQuery,
  type Category,
  type Outlet,
  type PaymentMethod,
  type Product,
  type StoreSettings,
  type Transaction,
  type TransactionItemRecord,
  type Voucher,
} from '@/hooks/db-hooks';
import { CART_DRAFT_KEY, usePermissions } from '@/hooks/use-permissions';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { useTimedMenu } from '@/data/use-timed-menu';
import { useOutletMenu } from '@/data/outlet-menu';
import { cancelOrder, createOrder, updateOrder } from '@/data/order-service';
import { cashLookup } from '@/data/payment-methods';
import { useOutletScope } from '@/data/scope';
import type { OrderItem } from '@/data/orders';
import {
  addLine,
  cartTotals,
  lineDiscount,
  linePrice,
  lineTotal,
  lineVariants,
  qtyOf,
  refreshLines,
  voucherProblem,
  voucherRule,
  type CartLine,
  type DiscountRule,
} from '@/domain/cart';
import {
  channelMethodId,
  channelName,
  channelSetting,
  priceList,
  soldIn,
  commissionOf,
  isChannel,
  type ChannelId,
} from '@/domain/channels';
import { phoneKey, validPhone } from '@/domain/customers';
import { needsKitchen, stageAfterSave } from '@/domain/kitchen';
import { paymentState, type PaymentEntry } from '@/domain/payment';
import {
  placeMissing,
  serviceMode,
  type ServiceMode,
} from '@/domain/service-mode';
import { outletTables, TAKEAWAY } from '@/domain/tables';

export type Line = CartLine<Product>;
export interface Draft {
  outletId: string;
  lines: Line[];
  editingId: string | null;
  customer: string;
  whatsapp: string;
  table: string;
  remarks: string;
  channel: ChannelId | null;
  channelRef: string;
  discount: DiscountRule | null;
  voucherCode: string | null;
  payments: PaymentEntry[];
}
const EMPTY: Draft = {
  outletId: '',
  lines: [],
  editingId: null,
  customer: '',
  whatsapp: '',
  table: TAKEAWAY,
  remarks: '',
  channel: null,
  channelRef: '',
  discount: null,
  voucherCode: null,
  payments: [],
};
const OUTLET_KEY = 'moora_active_outlet_id';

function readDraft(): Draft {
  try {
    return {
      ...EMPTY,
      ...JSON.parse(localStorage.getItem(CART_DRAFT_KEY) || '{}'),
    };
  } catch {
    return EMPTY;
  }
}

export interface SaleResult {
  transaction: Transaction;
  items: TransactionItemRecord[];
}

function useCashierState() {
  const location = useLocation();
  const navigate = useNavigate();
  const { canEdit } = usePermissions();
  const canSell = canEdit('cashier');

  // ── Outlet ──
  const allOutlets = useDbQuery<Outlet>('outlets');
  const outlets = useMemo(
    () => allOutlets.filter((o) => o.isActive !== false),
    [allOutlets],
  );
  const locked = useOutletScope();
  const [chosen, setChosen] = useState(
    () => localStorage.getItem(OUTLET_KEY) || '',
  );
  // Admin yang hanya punya satu outlet tidak perlu memilih.
  const outletId =
    locked ??
    (outlets.some((o) => String(o.id) === chosen)
      ? chosen
      : outlets.length === 1
        ? String(outlets[0].id)
        : '');
  const outlet = useMemo(
    () => outlets.find((o) => String(o.id) === outletId) ?? null,
    [outlets, outletId],
  );
  const mode: ServiceMode = serviceMode(outlet);

  // ── Data ──
  const allProducts = useDbQuery<Product>('products');
  const allCategories = useDbQuery<Category>('categories');
  const methods = useDbQuery<PaymentMethod>('paymentMethods');
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const vouchers = useDbQuery<Voucher>('vouchers');
  const { menu: plainMenu, loading: menuLoading } = useOutletMenu(outlet);
  const menu = useTimedMenu(plainMenu, outletId);
  const today = useMemo(() => startOfDay(new Date()), []);
  const { orders } = useOrders({ since: today, outletId: outletId || '-' });
  const bills = useMemo(
    () => orders.filter((o) => o.status === 'belum lunas'),
    [orders],
  );
  const billItems = useOrderItems(bills);
  const tables = useMemo(() => outletTables(outlet, store), [outlet, store]);
  const categories = useMemo(
    () =>
      [...allCategories].sort(
        (a, b) =>
          (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name),
      ),
    [allCategories],
  );
  const paymentMethods = useMemo(
    () =>
      methods
        .filter(
          (m) =>
            (m as any).isActive !== false &&
            (!m.outletId || String(m.outletId) === outletId),
        )
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)),
    [methods, outletId],
  );

  // ── Keranjang ──
  const [draft, setDraft] = useState<Draft>(readDraft);
  const patch = (next: Partial<Draft>) => setDraft((d) => ({ ...d, ...next }));
  useEffect(() => {
    try {
      localStorage.setItem(CART_DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
      console.warn('[kasir] keranjang tidak tersimpan:', e);
    }
  }, [draft]);
  // Keranjang milik outlet lain tidak boleh terbawa.
  useEffect(() => {
    if (!outletId) return;
    setDraft((d) => (d.outletId === outletId ? d : { ...EMPTY, outletId }));
  }, [outletId]);

  const channel = draft.channel
    ? channelSetting(outlet?.channels, draft.channel)
    : null;
  const prices = useMemo(
    () => priceList(outlet?.channels, draft.channel),
    [outlet?.channels, draft.channel],
  );
  const taxRate =
    store?.enableTax && !draft.channel ? Number(store.taxPercentage) || 0 : 0;
  const totals = useMemo(
    () => cartTotals(draft.lines, draft.discount, taxRate, prices),
    [draft.lines, draft.discount, taxRate, prices],
  );
  const count = draft.lines.reduce((n, l) => n + l.qty, 0);

  // Harga terjadwal atau harga dari admin bisa berganti saat keranjang masih terisi. Selama uang sedang
  // diterima tagihannya dibiarkan, supaya angka yang sudah disebut ke pelanggan tidak berubah.
  const [paying, setPaying] = useState(false);
  const quoted = paying || draft.payments.length > 0;
  useEffect(() => {
    if (quoted || draft.outletId !== outletId) return;
    const lines = refreshLines(draft.lines, menu);
    if (lines === draft.lines) return;
    setDraft((d) => ({ ...d, lines: refreshLines(d.lines, menu) }));
    const next = cartTotals(lines, draft.discount, taxRate, prices);
    if (next.total !== totals.total)
      toast.info(
        `Harga menu berubah. Total sekarang Rp ${next.total.toLocaleString('id-ID')}.`,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [menu, draft.lines, draft.outletId, outletId, quoted]);

  const held = useMemo(() => {
    const map = new Map<string, number>();
    if (draft.editingId)
      for (const i of billItems)
        if (String(i.transactionId) === draft.editingId)
          map.set(
            String(i.productId),
            (map.get(String(i.productId)) ?? 0) + i.quantity,
          );
    return map;
  }, [billItems, draft.editingId]);
  /** Stok yang boleh dijual, termasuk yang sudah dipegang bill yang sedang diubah. */
  const stockOf = (productId: string | number): number => {
    const product =
      menu.find((p) => String(p.id) === String(productId)) ??
      draft.lines.find((l) => String(l.product.id) === String(productId))
        ?.product;
    if (!product || product.trackStock === false) return Infinity;
    return (Number(product.stock) || 0) + (held.get(String(productId)) ?? 0);
  };
  const leftOf = (productId: string | number) =>
    stockOf(productId) - qtyOf(draft.lines, productId);

  const add = (line: Omit<Line, 'key'>): boolean => {
    if (!canSell) {
      toast.error('Akun ini tidak bisa membuat transaksi.');
      return false;
    }
    const left = leftOf(line.product.id!);
    if (line.qty > left) {
      toast.error(
        left > 0
          ? `Stok ${line.product.name} tinggal ${left}.`
          : `Stok ${line.product.name} habis.`,
      );
      return false;
    }
    setDraft((d) => ({
      ...d,
      lines: addLine(d.lines, { ...line, key: crypto.randomUUID() }),
    }));
    return true;
  };
  const replace = (key: string, line: Omit<Line, 'key'>): boolean => {
    const current = draft.lines.find((l) => l.key === key);
    if (!current) return false;
    const left = leftOf(line.product.id!) + current.qty;
    if (line.qty > left) {
      toast.error(`Stok ${line.product.name} tinggal ${left}.`);
      return false;
    }
    setDraft((d) => ({
      ...d,
      lines: d.lines.map((l) => (l.key === key ? { ...line, key } : l)),
    }));
    return true;
  };
  const step = (line: Line, delta: number) => {
    if (line.qty + delta <= 0) remove(line.key);
    else replace(line.key, { ...line, qty: line.qty + delta });
  };
  const remove = (key: string) =>
    setDraft((d) => {
      const lines = d.lines.filter((l) => l.key !== key);
      return {
        ...d,
        lines,
        ...(lines.length ? {} : { discount: null, voucherCode: null }),
      };
    });
  const reset = () => setDraft({ ...EMPTY, outletId });
  const clear = () => {
    const before = draft;
    reset();
    toast('Keranjang dikosongkan', {
      action: { label: 'Urungkan', onClick: () => setDraft(before) },
    });
  };
  const chooseOutlet = (id: string) => {
    if (draft.lines.length) {
      toast.error('Simpan atau kosongkan keranjang sebelum pindah outlet.');
      return;
    }
    localStorage.setItem(OUTLET_KEY, id);
    setChosen(id);
  };

  // Voucher diperiksa lagi setiap isi keranjang berubah.
  const applyVoucher = (code: string): boolean => {
    const voucher = vouchers.find(
      (v) => v.code.toUpperCase() === code.trim().toUpperCase(),
    );
    const problem = voucherProblem(voucher, draft.lines, Date.now(), prices);
    if (problem) {
      toast.error(problem);
      return false;
    }
    patch({ discount: voucherRule(voucher!), voucherCode: voucher!.code });
    return true;
  };
  useEffect(() => {
    if (
      !draft.voucherCode ||
      !draft.lines.length ||
      !vouchers.length ||
      draft.editingId ||
      quoted
    )
      return;
    const voucher = vouchers.find((v) => v.code === draft.voucherCode);
    const problem = voucherProblem(voucher, draft.lines, Date.now(), prices);
    if (problem) {
      patch({ discount: null, voucherCode: null });
      toast.warning(`Voucher dilepas. ${problem}`);
      return;
    }
    // Nilai voucher yang diubah admin langsung dipakai.
    const rule = voucherRule(voucher!);
    if (JSON.stringify(rule) !== JSON.stringify(draft.discount))
      patch({ discount: rule });
  }, [
    draft.lines,
    draft.voucherCode,
    draft.discount,
    vouchers,
    draft.editingId,
    prices,
    quoted,
  ]);

  // ── Simpan ──
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);

  const problem = (): string | null => {
    if (!outlet) return 'Pilih outlet terlebih dahulu.';
    if (!draft.lines.length) return 'Keranjang masih kosong.';
    if (!draft.channel && placeMissing(mode, draft.table))
      return 'Pilih nomor meja terlebih dahulu.';
    if (!draft.channel && draft.whatsapp.trim() && !validPhone(draft.whatsapp))
      return 'Nomor WhatsApp pelanggan belum benar.';
    for (const line of draft.lines) {
      if (!line.locked && !soldIn(line.product.id, prices))
        return `${line.product.name} tidak dijual di ${channelName(draft.channel)}.`;
      const stock = stockOf(line.product.id!);
      if (qtyOf(draft.lines, line.product.id!) > stock)
        return `Stok ${line.product.name} tinggal ${Math.max(0, stock)}.`;
    }
    return null;
  };

  const orderItems = (): OrderItem[] =>
    draft.lines.map((l) => ({
      product_id: String(l.product.id),
      product_name: l.product.name,
      quantity: l.qty,
      price: linePrice(l, prices),
      hpp: Number(l.product.hpp) || 0,
      subtotal: lineTotal(l, prices),
      discount_type: l.discountType,
      discount_value: l.discountValue,
      discount_amount: lineDiscount(l, prices),
      selected_variants: lineVariants(l, prices),
      notes: l.notes || null,
      track_stock: l.product.trackStock !== false,
    }));

  /** Satu-satunya jalan menyimpan pesanan dari kasir. */
  const persist = async (
    payments: PaymentEntry[],
    paid: boolean,
  ): Promise<SaleResult> => {
    const issue = problem();
    if (issue) throw new Error(issue);
    const items = orderItems();
    const pay = paymentState(totals.total, payments);
    if (paid && !pay.settled)
      throw new Error('Uang yang diterima belum cukup untuk tagihan ini.');
    // Uang yang sudah masuk lewat QRIS, transfer, atau ojek online harus tetap tercatat walau stoknya kurang.
    const isCash = cashLookup(methods);
    const guardStock =
      !draft.channel && payments.every((p) => isCash(String(p.methodId)));
    const commission = draft.channel
      ? commissionOf(totals.total, channel!.commission)
      : 0;
    const editing = bills.find((b) => String(b.id) === draft.editingId);
    const lines = (
      rows: {
        productId: string | number;
        quantity: number;
        notes?: string | null;
      }[],
    ) =>
      rows
        .map((r) => `${r.productId}x${r.quantity}:${r.notes ?? ''}`)
        .sort()
        .join('|');
    const before = lines(
      billItems.filter(
        (i) => editing && String(i.transactionId) === String(editing.id),
      ),
    );
    const after = lines(
      items.map((i) => ({
        productId: i.product_id,
        quantity: i.quantity,
        notes: i.notes,
      })),
    );
    const cooks =
      outlet!.kitchenEnabled === true &&
      needsKitchen(
        items.map((i) => ({ productId: i.product_id })),
        allProducts,
        allCategories,
      );
    const now = new Date().toISOString();
    const fields = {
      subtotal: totals.subtotal,
      discountType: draft.discount?.type ?? null,
      discountValue: draft.discount?.value ?? 0,
      discountAmount: totals.discount,
      voucherCode: draft.voucherCode,
      taxAmount: totals.tax,
      adminFee: pay.fee,
      taxAndService: totals.tax + pay.fee,
      total: pay.total,
      profit: totals.profit - commission,
      payments,
      paymentAmount: pay.paid,
      change: paid ? pay.change : 0,
      paymentMethodId: payments.at(-1)?.methodId ?? null,
      customerName: draft.customer.trim() || null,
      whatsapp: (!draft.channel && phoneKey(draft.whatsapp)) || null,
      tableNumber: draft.channel ? TAKEAWAY : draft.table.trim(),
      remarks: draft.remarks.trim() || null,
      channel: draft.channel,
      channelRef: draft.channel ? draft.channelRef.trim() || null : null,
      channelCommission: commission,
      status: paid ? 'lunas' : 'belum lunas',
      kitchenStatus: stageAfterSave(
        editing?.kitchenStatus,
        cooks,
        before !== after,
      ),
      ...(editing ? {} : { openedAt: now }),
      ...(paid ? { closedAt: now } : {}),
    };
    const saved = draft.editingId
      ? await updateOrder(draft.editingId, fields, items, guardStock)
      : await createOrder(
          fields,
          items,
          { ...outlet!, id: String(outlet!.id) },
          guardStock,
        );
    return {
      transaction: fromDb(saved) as Transaction,
      items: saved.items.map((item, i) => ({
        ...fromDb(item),
        id: i,
        transactionId: saved.id,
      })) as TransactionItemRecord[],
    };
  };
  const guarded = async <T,>(work: () => Promise<T>): Promise<T | null> => {
    if (saving.current) return null;
    saving.current = true;
    setBusy(true);
    try {
      return await work();
    } catch (e) {
      // Keranjang sengaja dibiarkan supaya kasir bisa mencoba lagi.
      toast.error(
        (e as Error).message ||
          'Gagal menyimpan. Keranjang tetap ada, coba lagi.',
      );
      return null;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const hold = (payments = draft.payments) =>
    guarded(async () => {
      const { transaction } = await persist(payments, false);
      toast.success(
        `Pesanan ${transaction.queueNumber ?? transaction.receiptNumber} disimpan, belum dibayar.`,
      );
      reset();
      return transaction;
    });
  const settle = (payments: PaymentEntry[]) =>
    guarded(async () => {
      const result = await persist(payments, true);
      reset();
      return result;
    });
  /** Pesanan GoFood dan sejenisnya sudah dibayar di aplikasi. */
  const settleChannel = () =>
    isChannel(draft.channel)
      ? settle([
          {
            methodId: channelMethodId(draft.channel),
            methodName: channelName(draft.channel)!,
            amount: totals.total,
            date: new Date().toISOString(),
          },
        ])
      : Promise.resolve(null);

  const openBill = (bill: Transaction) => {
    if (draft.lines.length && draft.editingId !== String(bill.id)) {
      toast.error('Simpan atau kosongkan keranjang dulu.');
      return false;
    }
    const rows = billItems.filter(
      (i) => String(i.transactionId) === String(bill.id),
    );
    if (!rows.length) {
      toast.error('Isi pesanan belum termuat. Coba lagi sebentar.');
      return false;
    }
    setDraft({
      outletId,
      editingId: String(bill.id),
      customer: bill.customerName ?? '',
      whatsapp: bill.whatsapp ?? '',
      table: bill.tableNumber || TAKEAWAY,
      remarks: bill.remarks ?? '',
      channel: isChannel(bill.channel) ? bill.channel : null,
      channelRef: bill.channelRef ?? '',
      voucherCode: bill.voucherCode ?? null,
      // Jumlah potongan dikunci sebagai nominal supaya aturan voucher yang berubah tidak mengubah tagihan lama.
      discount:
        bill.discountAmount > 0
          ? bill.voucherCode || !bill.discountType
            ? { type: 'nominal', value: bill.discountAmount }
            : {
                type: bill.discountType as DiscountRule['type'],
                value: bill.discountValue,
              }
          : null,
      payments: (bill.payments ?? []).map((p) => ({
        ...p,
        date: String(p.date),
      })),
      lines: rows.map((i) => {
        const product =
          menu.find((p) => String(p.id) === String(i.productId)) ??
          allProducts.find((p) => String(p.id) === String(i.productId));
        return {
          key: crypto.randomUUID(),
          qty: i.quantity,
          variants: (i.selectedVariants ?? []) as Line['variants'],
          notes: i.notes ?? '',
          locked: true,
          discountType: i.discountType as Line['discountType'],
          discountValue: Number(i.discountValue) || 0,
          product: {
            ...(product ?? {
              categoryId: '',
              sku: '',
              stock: 0,
              unit: '',
              trackStock: false,
            }),
            id: i.productId,
            name: i.productName,
            price: i.price,
            hpp: i.hpp,
          } as Product,
        };
      }),
    });
    return true;
  };
  const cancelBill = (bill: Transaction, reason: string) =>
    guarded(async () => {
      await cancelOrder(bill.id!, reason);
      if (draft.editingId === String(bill.id)) reset();
      toast.success(
        `Pesanan ${bill.queueNumber ?? bill.receiptNumber} dibatalkan. Stok dikembalikan.`,
      );
      return true;
    });

  // Dibuka dari Pesanan Aktif.
  const wanted = (location.state as { billId?: string } | null)?.billId;
  useEffect(() => {
    if (!wanted || menuLoading) return;
    const bill = bills.find((b) => String(b.id) === wanted);
    if (!bill || !billItems.some((i) => String(i.transactionId) === wanted))
      return;
    navigate('.', { replace: true, state: null });
    openBill(bill);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [wanted, menuLoading, bills, billItems]);

  return {
    canSell,
    outlets,
    outletId,
    outlet,
    locked: !!locked,
    mode,
    chooseOutlet,
    menu,
    menuLoading: !!outletId && menuLoading,
    categories,
    paymentMethods,
    store,
    tables,
    bills,
    billItems,
    draft,
    patch,
    totals,
    count,
    prices,
    taxRate,
    add,
    replace,
    step,
    remove,
    clear,
    reset,
    stockOf,
    leftOf,
    applyVoucher,
    problem,
    busy,
    hold,
    settle,
    settleChannel,
    openBill,
    cancelBill,
    paying,
    setPaying,
  };
}

type Cashier = ReturnType<typeof useCashierState>;
const Context = createContext<Cashier | null>(null);
export function CashierProvider({ children }: { children: ReactNode }) {
  return (
    <Context.Provider value={useCashierState()}>{children}</Context.Provider>
  );
}
export function useCashier(): Cashier {
  const value = useContext(Context);
  if (!value) throw new Error('useCashier dipakai di luar CashierProvider');
  return value;
}
