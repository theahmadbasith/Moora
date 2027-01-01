import React, { createContext, useContext, useState, useRef, useEffect, useMemo } from 'react';
import { useDbQuery, fromDb, type Product, type Category, type Transaction, type TransactionItemRecord, type PaymentMethod, type StoreSettings, type Voucher, type Outlet } from '@/hooks/db-hooks';
import { useLocation } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { useOutletMenu } from '@/data/outlet-menu';
import { cancelOrder, createOrder, updateOrder } from '@/data/order-service';
import type { OrderItem } from '@/data/orders';
import { usePermissions } from '@/hooks/use-permissions';
import { needsKitchen, stageAfterSave } from '@/domain/kitchen';
import { useOutletScope } from '@/data/scope';
import { toast } from 'sonner';

export interface CartItem {
  product: Product;
  qty: number;
  discountType: 'percentage' | 'nominal' | null;
  discountValue: number;
  selectedVariants?: { groupName: string; optionName: string; price: number }[];
  notes?: string;
}

export const getItemSubtotal = (item: CartItem) => {
  const variantsPrice = item.selectedVariants?.reduce((s, v) => s + v.price, 0) || 0;
  const base = (item.product.price + variantsPrice) * item.qty;
  if (item.discountType === 'percentage') return base * (1 - item.discountValue / 100);
  if (item.discountType === 'nominal') return base - item.discountValue;
  return base;
};

interface CashierContextType {
  // States
  search: string;
  setSearch: (s: string) => void;
  filterCategory: string;
  setFilterCategory: (s: string) => void;
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  editingTxId: string | number | null;
  setEditingTxId: (id: string | number | null) => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (open: boolean) => void;
  midtransPaymentType: 'qris' | 'transfer' | 'e-wallet' | 'lainnya' | null;
  setMidtransPaymentType: (type: 'qris' | 'transfer' | 'e-wallet' | 'lainnya' | null) => void;
  outlets: Outlet[];
  activeOutletId: string;
  setActiveOutletId: (id: string) => void;
  activeOutlet: Outlet | null;
  txDiscountType: 'percentage' | 'nominal' | null;
  setTxDiscountType: (type: 'percentage' | 'nominal' | null) => void;
  txDiscountValue: string;
  setTxDiscountValue: (val: string) => void;
  discountDialogOpen: boolean;
  setDiscountDialogOpen: (open: boolean) => void;
  tempDiscountType: 'percentage' | 'nominal';
  setTempDiscountType: (type: 'percentage' | 'nominal') => void;
  tempDiscountValue: string;
  setTempDiscountValue: (val: string) => void;
  paymentMethodId: string;
  setPaymentMethodId: (id: string) => void;
  paymentAmount: string;
  setPaymentAmount: (val: string) => void;
  payments: { methodId: string | number; methodName: string; amount: number; date: Date }[];
  setPayments: React.Dispatch<React.SetStateAction<{ methodId: string | number; methodName: string; amount: number; date: Date }[]>>;
  isQuickAdding: boolean;
  setIsQuickAdding: (val: boolean) => void;
  receiptOpen: boolean;
  setReceiptOpen: (open: boolean) => void;
  lastTransaction: Transaction | null;
  setLastTransaction: (tx: Transaction | null) => void;
  lastTxItems: TransactionItemRecord[];
  setLastTxItems: (items: TransactionItemRecord[]) => void;
  customerName: string;
  setCustomerName: (s: string) => void;
  tableNumber: string;
  setTableNumber: (s: string) => void;
  remarks: string;
  setRemarks: (s: string) => void;
  scannerOpen: boolean;
  setScannerOpen: (open: boolean) => void;
  openBillsOpen: boolean;
  setOpenBillsOpen: (open: boolean) => void;
  editingItemNotes: number | null;
  setEditingItemNotes: (idx: number | null) => void;
  tempItemNotes: string;
  setTempItemNotes: (s: string) => void;
  cancelDialogOpen: boolean;
  setCancelDialogOpen: (open: boolean) => void;
  cancelTargetTx: Transaction | null;
  setCancelTargetTx: (tx: Transaction | null) => void;
  scanInput: string;
  setScanInput: (s: string) => void;
  voucherCode: string;
  setVoucherCode: (s: string) => void;
  voucherApplied: Voucher | null;
  setVoucherApplied: (v: Voucher | null) => void;
  voucherLoading: boolean;
  setVoucherLoading: (loading: boolean) => void;
  isCheckingOut: boolean;
  setIsCheckingOut: (val: boolean) => void;
  checkoutDataCache: any;
  setCheckoutDataCache: (data: any) => void;
  
  // Ref
  scanInputRef: React.RefObject<HTMLInputElement | null>;

  // Variant States
  variantProduct: Product | null;
  setVariantProduct: (p: Product | null) => void;
  variantSelection: Record<string, Record<string, number>>;
  setVariantSelection: React.Dispatch<React.SetStateAction<Record<string, Record<string, number>>>>;
  variantNotes: string;
  setVariantNotes: (s: string) => void;

  // Realtime Data
  products: Product[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  storeSettings: StoreSettings | undefined;
  allBills: Transaction[];
  openBills: Transaction[];
  vouchers: Voucher[];
  loading: boolean;

  // Computed / Memos
  cartProductIds: Set<number | string>;
  filtered: Product[];
  subtotal: number;
  txDiscountAmount: number;
  ppnAmount: number;
  adminFee: number;
  taxAndService: number;
  total: number;
  totalPaidSoFar: number;
  totalProfit: number;
  cartCount: number;
  openBillsCount: number;
  hasEditAccess: boolean;

  // Constants / Variables
  remainingToPay: number;
  currentPaidAmount: number;
  change: number;

  // Handlers
  doFullReset: () => void;
  addToCart: (product: Product, variants?: { groupName: string; optionName: string; price: number }[], notes?: string) => void;
  updateQty: (index: number, delta: number) => void;
  removeFromCart: (index: number) => void;
  updateItemNotes: (index: number, notes: string) => void;
  saveOpenBill: () => Promise<void>;
  loadOpenBill: (tx: Transaction) => Promise<void>;
  cancelOpenBill: (tx: Transaction) => Promise<void>;
  handleCancelFromCart: () => void;
  handleCancelFromList: (bill: Transaction) => void;
  handleCheckout: () => Promise<void>;
  processCheckoutToDb: (overrideData?: any) => Promise<void>;
  handleScan: (barcode: string) => void;
  handleScanKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  rp: (n: number | string) => string;
}

const CashierContext = createContext<CashierContextType | undefined>(undefined);

export const CashierProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  // ==========================================
  // States
  // ==========================================
  // Load initial values from cache
  const cachedState = useMemo(() => {
    try {
      const cached = sessionStorage.getItem('cashier_session_state');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.payments) {
          parsed.payments = parsed.payments.map((p: any) => ({
            ...p,
            date: new Date(p.date)
          }));
        }
        return parsed;
      }
    } catch (e) {
      console.warn('Failed to load cached cashier session:', e);
    }
    return null;
  }, []);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartItem[]>(() => cachedState?.cart || []);
  const [editingTxId, setEditingTxId] = useState<string | number | null>(() => cachedState?.editingTxId ?? null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [midtransPaymentType, setMidtransPaymentType] = useState<'qris' | 'transfer' | 'e-wallet' | 'lainnya' | null>(null);
  const [txDiscountType, setTxDiscountType] = useState<'percentage' | 'nominal' | null>(() => cachedState?.txDiscountType ?? null);
  const [txDiscountValue, setTxDiscountValue] = useState(() => cachedState?.txDiscountValue || '');
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [tempDiscountType, setTempDiscountType] = useState<'percentage' | 'nominal'>('nominal');
  const [tempDiscountValue, setTempDiscountValue] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [payments, setPayments] = useState<{ methodId: string | number; methodName: string; amount: number; date: Date }[]>(() => cachedState?.payments || []);
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [lastTxItems, setLastTxItems] = useState<TransactionItemRecord[]>([]);
  const [customerName, setCustomerName] = useState(() => cachedState?.customerName || '');
  const [tableNumber, setTableNumber] = useState(() => cachedState?.tableNumber || 'Bawa Pulang');
  const [remarks, setRemarks] = useState(() => cachedState?.remarks || '');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [openBillsOpen, setOpenBillsOpen] = useState(false);
  const [editingItemNotes, setEditingItemNotes] = useState<number | null>(null);
  const [tempItemNotes, setTempItemNotes] = useState('');
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelTargetTx, setCancelTargetTx] = useState<Transaction | null>(null);
  const [scanInput, setScanInput] = useState('');
  const [voucherCode, setVoucherCode] = useState(() => cachedState?.voucherCode || '');
  const [voucherApplied, setVoucherApplied] = useState<Voucher | null>(() => cachedState?.voucherApplied || null);
  const [voucherLoading, setVoucherLoading] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutDataCache, setCheckoutDataCache] = useState<any>(null);

  const { canEdit } = usePermissions();
  const hasEditAccess = canEdit('cashier');

  // Variant States
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [variantSelection, setVariantSelection] = useState<Record<string, Record<string, number>>>({});
  const [variantNotes, setVariantNotes] = useState('');

  // ==========================================
  // Refs
  // ==========================================
  const scanInputRef = useRef<HTMLInputElement>(null);
  /** Mencegah ketukan ganda pada tombol bayar membuat dua pesanan. */
  const savingRef = useRef(false);

  // ==========================================
  // Firebase realtime queries
  // ==========================================
  const realtimeProducts = useDbQuery<Product>('products') || [];
  const realtimeCategories = useDbQuery<Category>('categories') || [];
  const realtimePaymentMethods = useDbQuery<PaymentMethod>('paymentMethods') || [];
  const realtimeStoreSettings = useDbQuery<StoreSettings>('storeSettings') || [];
  const realtimeVouchers = useDbQuery<Voucher>('vouchers') || [];
  const realtimeOutlets = useDbQuery<Outlet>('outlets') || [];

  const outlets = useMemo(() => realtimeOutlets.filter(o => o.isActive !== false), [realtimeOutlets]);

  // Akun outlet terkunci ke outletnya; admin memilih dulu.
  const lockedOutletId = useOutletScope();
  const [chosenOutletId, setChosenOutletId] = useState(() => localStorage.getItem('moora_active_outlet_id') || '');
  const activeOutletId = lockedOutletId ?? chosenOutletId;
  const setActiveOutletId = (id: string) => {
    if (lockedOutletId || id === chosenOutletId) return;
    if (cart.length > 0) { toast.error('Selesaikan atau kosongkan keranjang sebelum pindah outlet.'); return; }
    setChosenOutletId(id);
    localStorage.setItem('moora_active_outlet_id', id);
  };
  const activeOutlet = useMemo(() => outlets.find(o => String(o.id) === String(activeOutletId)) || null, [outlets, activeOutletId]);

  const { menu: products, loading: menuLoading } = useOutletMenu(activeOutlet);

  const categories = useMemo(() => {
    return [...realtimeCategories].sort((a, b) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      if (a.createdAt && b.createdAt) return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return String(a.id).localeCompare(String(b.id));
    });
  }, [realtimeCategories]);
  const paymentMethods = realtimePaymentMethods;
  const storeSettings = realtimeStoreSettings[0];
  const today = useMemo(() => startOfDay(new Date()), []);
  const { orders: allBills } = useOrders({ since: today, outletId: activeOutletId || '-' });
  const openBills = useMemo(() => allBills.filter(t => t.status === 'belum lunas'), [allBills]);
  const billItems = useOrderItems(openBills);
  const vouchers = useMemo(() => realtimeVouchers.filter(v => v.isActive), [realtimeVouchers]);
  
  const loading = menuLoading || (realtimeProducts.length === 0 && realtimeCategories.length === 0);

  // ==========================================
  // Memoized Calculations
  // ==========================================
  const cartProductIds = useMemo(() => new Set(cart.map(c => c.product.id)), [cart]);

  const filtered = useMemo(() => {
    let result = products?.filter(p => {
      const matchSearch = (p.name || '').toLowerCase().includes(search.toLowerCase());
      const matchCategory = filterCategory === 'all' || String(p.categoryId) === String(filterCategory);
      return matchSearch && matchCategory && (p.trackStock === false || p.stock > 0 || cartProductIds.has(p.id!));
    }) ?? [];

    if (filterCategory === 'all') {
      result = result.sort((a, b) => {
        const catA = categories?.findIndex(c => String(c.id) === String(a.categoryId)) ?? 0;
        const catB = categories?.findIndex(c => String(c.id) === String(b.categoryId)) ?? 0;
        return catA - catB;
      });
    }

    return result;
  }, [products, search, filterCategory, cartProductIds, categories]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + getItemSubtotal(item), 0), [cart]);

  const txDiscountAmount = useMemo(() => {
    return txDiscountType === 'percentage'
      ? subtotal * (Number(txDiscountValue) || 0) / 100
      : txDiscountType === 'nominal' ? Number(txDiscountValue) || 0 : 0;
  }, [subtotal, txDiscountType, txDiscountValue]);

  const ppnAmount = useMemo(() => {
    if (!storeSettings?.enableTax) return 0;
    const baseTotal = Math.max(0, subtotal - txDiscountAmount);
    return Math.round(baseTotal * (storeSettings.taxPercentage || 0) / 100);
  }, [storeSettings, subtotal, txDiscountAmount]);

  const adminFee = useMemo(() => {
    const currentMethod = paymentMethods?.find(m => m.id!.toString() === paymentMethodId);
    const isMidtrans = currentMethod && currentMethod.provider !== 'manual';

    if (isMidtrans) {
      const baseTotal = Math.max(0, subtotal - txDiscountAmount);
      if (currentMethod.category === 'qris') return Math.round(baseTotal * 0.007);
      if (currentMethod.category === 'e-wallet') return Math.round(baseTotal * 0.02);
      if (currentMethod.category === 'transfer') return 4000;
      if (currentMethod.category === 'lainnya') return Math.round(baseTotal * 0.03);
    }
    return 0;
  }, [paymentMethodId, paymentMethods, subtotal, txDiscountAmount]);

  const taxAndService = useMemo(() => {
    return ppnAmount + adminFee;
  }, [ppnAmount, adminFee]);

  const total = useMemo(() => Math.max(0, subtotal - txDiscountAmount) + taxAndService, [subtotal, txDiscountAmount, taxAndService]);
  const totalPaidSoFar = useMemo(() => payments.reduce((sum, p) => sum + p.amount, 0), [payments]);
  const totalProfit = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.product.price - item.product.hpp) * item.qty, 0) - txDiscountAmount;
  }, [cart, txDiscountAmount]);

  const remainingToPay = Math.max(0, total - totalPaidSoFar);
  const currentPaidAmount = Number(paymentAmount) || 0;
  const change = (totalPaidSoFar + currentPaidAmount) - total;

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const openBillsCount = openBills?.length ?? 0;

  // ==========================================
  // Effects
  // ==========================================
  // Save state to sessionStorage
  useEffect(() => {
    try {
      const stateToCache = {
        cart,
        editingTxId,
        customerName,
        tableNumber,
        remarks,
        txDiscountType,
        txDiscountValue,
        payments,
        voucherCode,
        voucherApplied,
      };
      sessionStorage.setItem('cashier_session_state', JSON.stringify(stateToCache));
    } catch (e) {
      console.warn('Failed to cache cashier session:', e);
    }
  }, [
    cart,
    editingTxId,
    customerName,
    tableNumber,
    remarks,
    txDiscountType,
    txDiscountValue,
    payments,
    voucherCode,
    voucherApplied,
  ]);

  // Focus SKU / Barcode input on scanInput cleared
  useEffect(() => {
    if (scanInput === '' && scanInputRef.current) {
      scanInputRef.current.focus();
    }
  }, [scanInput]);

  // Handle auto-load from ActiveOrders
  useEffect(() => {
    if (!loading && location.state?.loadBillId) {
      const billId = location.state.loadBillId;
      const billToLoad = openBills.find(b => b.id === billId);
      if (billToLoad) {
        // Clear state to prevent infinite loop
        window.history.replaceState({}, document.title);
        loadOpenBill(billToLoad);
      }
    }
  }, [loading, location.state, openBills]);

  // ==========================================
  // Handlers
  // ==========================================
  const doFullReset = () => {
    setCart([]);
    setEditingTxId(null);
    setTxDiscountType(null);
    setTxDiscountValue('');
    setPaymentMethodId('');
    setPaymentAmount('');
    setPayments([]);
    setCustomerName('');
    setTableNumber('Bawa Pulang');
    setRemarks('');
    setIsQuickAdding(false);
    setVoucherCode('');
    setVoucherApplied(null);
  };

  const addToCart = (product: Product, variants?: { groupName: string; optionName: string; price: number }[], notes?: string) => {
    if (!hasEditAccess) {
      toast.error('Akses ditolak. Anda tidak memiliki izin untuk melakukan transaksi.');
      return;
    }
    if (product.variants && product.variants.length > 0 && !variants) {
      setVariantProduct(product);
      setVariantSelection({});
      setVariantNotes('');
      return;
    }

    setCart(prev => {
      const existing = prev.find(c =>
        c.product.id === product.id &&
        JSON.stringify(c.selectedVariants || []) === JSON.stringify(variants || []) &&
        c.notes === notes
      );
      if (existing) {
        if (product.trackStock !== false && existing.qty >= product.stock) {
          toast.error('Stok tidak cukup');
          return prev;
        }
        return prev.map(c => c === existing ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { product, qty: 1, discountType: null, discountValue: 0, selectedVariants: variants, notes }];
    });
    setVariantProduct(null);
  };

  const updateQty = (index: number, delta: number) => {
    if (!hasEditAccess) return;
    setCart(prev => prev.map((c, i) => {
      if (i !== index) return c;
      const newQty = c.qty + delta;
      if (newQty <= 0) return c;
      if (c.product.trackStock !== false && newQty > c.product.stock) { toast.error('Stok tidak cukup'); return c; }
      return { ...c, qty: newQty };
    }));
  };

  const removeFromCart = (index: number) => {
    if (!hasEditAccess) return;
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const updateItemNotes = (index: number, notes: string) => {
    if (!hasEditAccess) return;
    setCart(prev => prev.map((c, i) => i === index ? { ...c, notes: notes.trim() || undefined } : c));
  };

  /** Stok yang masih boleh dipakai, termasuk yang sudah dipesan oleh bill ini. */
  const findShortage = (): string | null => {
    const editing = openBills.find(b => String(b.id) === String(editingTxId));
    const held = new Map<string, number>();
    for (const i of billItems) {
      if (editing && String(i.transactionId) === String(editing.id)) {
        held.set(String(i.productId), (held.get(String(i.productId)) ?? 0) + i.quantity);
      }
    }
    const wanted = new Map<string, number>();
    for (const c of cart) wanted.set(String(c.product.id), (wanted.get(String(c.product.id)) ?? 0) + c.qty);
    for (const [id, qty] of wanted) {
      const product = products.find(p => String(p.id) === id) ?? cart.find(c => String(c.product.id) === id)!.product;
      if (product.trackStock === false) continue;
      const available = Number(product.stock ?? 0) + (held.get(id) ?? 0);
      if (qty > available) return `Stok "${product.name}" tidak cukup (sisa ${available}, diminta ${qty}).`;
    }
    return null;
  };

  const orderItems = (): OrderItem[] => cart.map(c => ({
    product_id: String(c.product.id),
    product_name: c.product.name,
    quantity: c.qty,
    price: c.product.price,
    hpp: c.product.hpp ?? 0,
    subtotal: getItemSubtotal(c),
    discount_type: c.discountType,
    discount_value: c.discountValue,
    discount_amount: getItemSubtotal({ ...c, discountType: null }) - getItemSubtotal(c),
    selected_variants: c.selectedVariants ?? [],
    notes: c.notes ?? null,
    track_stock: c.product.trackStock !== false,
  }));

  /** Satu-satunya jalan menyimpan pesanan dari kasir. */
  const persistOrder = async (fields: Record<string, unknown>) => {
    if (!activeOutlet) throw new Error('Pilih outlet terlebih dahulu.');
    const shortage = findShortage();
    if (shortage) throw new Error(shortage);
    const items = orderItems();
    const editing = openBills.find(b => String(b.id) === String(editingTxId));
    const lines = (rows: { productId: string | number; quantity: number; notes?: string | null }[]) => rows.map(r => `${r.productId}x${r.quantity}:${r.notes ?? ''}`).sort().join('|');
    const before = lines(billItems.filter(i => editing && String(i.transactionId) === String(editing.id)));
    const after = lines(items.map(i => ({ productId: i.product_id, quantity: i.quantity, notes: i.notes })));
    const cooks = activeOutlet.kitchenEnabled === true && needsKitchen(items.map(i => ({ productId: i.product_id })), realtimeProducts, realtimeCategories);
    fields = { ...fields, kitchenStatus: stageAfterSave(editing?.kitchenStatus, cooks, before !== after) };
    return editingTxId
      ? updateOrder(editingTxId, fields, items)
      : createOrder(fields, items, { ...activeOutlet, id: String(activeOutlet.id) });
  };

  const saveOpenBill = async () => {
    if (!hasEditAccess) { toast.error('Akses ditolak.'); return; }
    if (cart.length === 0) { toast.error('Keranjang kosong'); return; }
    if (!tableNumber?.trim()) { toast.error('Harap pilih nomor meja terlebih dahulu.'); return; }
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      const order = await persistOrder({
        subtotal, discountType: txDiscountType, discountValue: Number(txDiscountValue) || 0, discountAmount: txDiscountAmount,
        taxAndService, taxAmount: ppnAmount, adminFee, total, profit: totalProfit,
        customerName: customerName.trim() || null, tableNumber: tableNumber.trim(), remarks: remarks.trim() || null,
        status: 'belum lunas', openedAt: new Date().toISOString(),
      });
      toast.success(`Bill ${order.receipt_number} disimpan`);
      doFullReset();
      setCartOpen(false);
    } catch (e: any) {
      // Keranjang sengaja dibiarkan agar kasir bisa mencoba lagi.
      toast.error(e?.message || 'Gagal menyimpan bill. Coba lagi.');
    } finally {
      savingRef.current = false;
    }
  };

  const loadOpenBill = async (tx: Transaction) => {
    if (!tx.id) return;
    const lines = billItems.filter(i => String(i.transactionId) === String(tx.id));
    const missing = lines.find(i => !realtimeProducts.some(p => String(p.id) === String(i.productId)));
    if (!lines.length || missing) {
      toast.error(missing ? `Produk "${missing.productName}" sudah tidak ada di katalog.` : 'Isi bill belum termuat. Coba lagi sebentar.');
      return;
    }
    setCart(lines.map(i => ({
      // Harga mengikuti saat bill dibuat, bukan harga terbaru.
      product: {
        ...(products.find(p => String(p.id) === String(i.productId)) ?? realtimeProducts.find(p => String(p.id) === String(i.productId))!),
        price: i.price, hpp: i.hpp,
      },
      qty: i.quantity,
      discountType: i.discountType as CartItem['discountType'],
      discountValue: i.discountValue || 0,
      selectedVariants: i.selectedVariants || [],
      notes: i.notes || '',
    })));
    setEditingTxId(tx.id);
    setTxDiscountType(tx.discountType as 'percentage' | 'nominal' | null);
    setTxDiscountValue(tx.discountType ? String(tx.discountValue) : '');
    setPayments(tx.payments || []);
    setCustomerName(tx.customerName || '');
    setTableNumber(tx.tableNumber || 'Bawa Pulang');
    setRemarks(tx.remarks || '');
    setOpenBillsOpen(false);
    setCartOpen(true);
  };

  const cancelOpenBill = async (tx: Transaction) => {
    if (!hasEditAccess) { toast.error('Akses ditolak.'); return; }
    if (!tx.id) return;
    try {
      await cancelOrder(tx.id, 'Bill dibatalkan sebelum dibayar');
      toast.success(`Bill ${tx.receiptNumber} dibatalkan`);
      setCancelDialogOpen(false);
      setCancelTargetTx(null);
      if (String(editingTxId) === String(tx.id)) {
        doFullReset();
        setCartOpen(false);
      }
    } catch (e: any) {
      toast.error(e?.message || 'Gagal membatalkan bill. Coba lagi.');
    }
  };

  const handleCancelFromCart = () => {
    const tx = openBills?.find(b => b.id === editingTxId);
    if (tx) {
      setCancelTargetTx(tx);
      setCancelDialogOpen(true);
    }
  };

  const handleCancelFromList = (bill: Transaction) => {
    setCancelTargetTx(bill);
    setCancelDialogOpen(true);
  };

  const handleCheckout = async () => {
    if (!tableNumber || !tableNumber.trim()) {
      toast.error('Harap pilih nomor meja terlebih dahulu untuk Makan di Tempat!');
      return;
    }
    if (totalPaidSoFar + currentPaidAmount < total) {
      toast.error('Jumlah pembayaran kurang dari total');
      return;
    }

    const currentMethod = paymentMethods?.find(m => m.id!.toString() === paymentMethodId);
    if (!currentMethod && currentPaidAmount > 0) {
      toast.error('Pilih metode pembayaran');
      return;
    }

    const isMidtrans = currentMethod && ['qris', 'transfer', 'e-wallet', 'lainnya'].includes(currentMethod.category);
    if (isMidtrans) {
      setCheckoutOpen(false);
      setMidtransPaymentType(currentMethod.category as 'qris' | 'transfer' | 'e-wallet' | 'lainnya');
    } else {
      processCheckoutToDb();
    }
  };

  const processCheckoutToDb = async (overrideData?: any) => {
    if (!hasEditAccess) { toast.error('Akses ditolak.'); return; }
    if (savingRef.current) return;
    savingRef.current = true;
    setIsCheckingOut(true);
    try {
      const finalPayments = overrideData ? overrideData.finalPayments : [...payments];
      const method = paymentMethods?.find(m => String(m.id) === paymentMethodId);
      if (!overrideData && currentPaidAmount > 0 && method) {
        finalPayments.push({ methodId: method.id!, methodName: method.name, amount: currentPaidAmount, date: new Date() });
      }
      const value = overrideData ?? { change, customerName, tableNumber, taxAndService, taxAmount: ppnAmount, adminFee, total };
      const saved = await persistOrder({
        subtotal, discountType: txDiscountType, discountValue: Number(txDiscountValue) || 0, discountAmount: txDiscountAmount,
        taxAndService: value.taxAndService, taxAmount: value.taxAmount, adminFee: value.adminFee, total: value.total,
        paymentMethodId: finalPayments.at(-1)?.methodId ?? 0,
        paymentAmount: finalPayments.reduce((sum: number, p: any) => sum + p.amount, 0),
        payments: finalPayments, change: value.change, profit: totalProfit,
        customerName: value.customerName?.trim() || null, tableNumber: value.tableNumber?.trim() || null,
        remarks: remarks.trim() || null, status: 'lunas', closedAt: new Date().toISOString(),
      });
      setLastTransaction(fromDb(saved) as Transaction);
      setLastTxItems(saved.items.map((item, i) => ({ ...fromDb(item), id: i, transactionId: saved.id })) as TransactionItemRecord[]);
      new Audio('/ding.mp3').play().catch(() => {});
      toast.success(`Transaksi berhasil! ${saved.receipt_number}`);
      setCheckoutOpen(false);
      setCartOpen(false);
      doFullReset();
      setTimeout(() => setReceiptOpen(true), 400);
    } catch (error: any) {
      console.error('[Cashier] checkout gagal:', error);
      // Pesanan belum tersimpan, jadi keranjang tetap utuh.
      toast.error(error?.message || 'Gagal memproses transaksi. Keranjang tetap tersimpan, coba lagi.');
    } finally {
      savingRef.current = false;
      setIsCheckingOut(false);
    }
  };

  const handleScan = (barcode: string) => {
    setScannerOpen(false);
    const product = products?.find(p => p.sku === barcode || p.barcode === barcode);
    if (product) {
      if (product.trackStock !== false && product.stock <= 0) {
        toast.error(`Stok ${product.name} habis`);
        return;
      }
      addToCart(product);
      toast.success(`Ditambahkan: ${product.name}`);
    } else {
      toast.error(`Produk dengan SKU/Barcode "${barcode}" tidak ditemukan`);
    }
  };

  const handleScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && scanInput.trim()) {
      const code = scanInput.trim();
      setScanInput('');
      const product = products?.find(p => p.sku === code || p.barcode === code);
      if (product) {
        if (product.trackStock !== false && product.stock <= 0) {
          toast.error(`Stok ${product.name} habis`);
          return;
        }
        addToCart(product);
        toast.success(`Ditambahkan: ${product.name}`);
      } else {
        toast.error(`Produk dengan SKU/Barcode "${code}" tidak ditemukan`);
      }
    }
  };

  const rp = (n: number | string) => {
    const val = Number(n) || 0;
    return `Rp ${val.toLocaleString('id-ID')}`;
  };

  return (
    <CashierContext.Provider
      value={{
        search, setSearch,
        filterCategory, setFilterCategory,
        cart, setCart,
        editingTxId, setEditingTxId,
        cartOpen, setCartOpen,
        checkoutOpen, setCheckoutOpen,
        midtransPaymentType, setMidtransPaymentType,
        txDiscountType, setTxDiscountType,
        txDiscountValue, setTxDiscountValue,
        discountDialogOpen, setDiscountDialogOpen,
        tempDiscountType, setTempDiscountType,
        tempDiscountValue, setTempDiscountValue,
        paymentMethodId, setPaymentMethodId,
        paymentAmount, setPaymentAmount,
        payments, setPayments,
        isQuickAdding, setIsQuickAdding,
        receiptOpen, setReceiptOpen,
        lastTransaction, setLastTransaction,
        lastTxItems, setLastTxItems,
        customerName, setCustomerName,
        tableNumber, setTableNumber,
        remarks, setRemarks,
        scannerOpen, setScannerOpen,
        openBillsOpen, setOpenBillsOpen,
        editingItemNotes, setEditingItemNotes,
        tempItemNotes, setTempItemNotes,
        cancelDialogOpen, setCancelDialogOpen,
        cancelTargetTx, setCancelTargetTx,
        scanInput, setScanInput,
        voucherCode, setVoucherCode,
        voucherApplied, setVoucherApplied,
        voucherLoading, setVoucherLoading,
        isCheckingOut, setIsCheckingOut,
        checkoutDataCache, setCheckoutDataCache,
        scanInputRef,
        variantProduct, setVariantProduct,
        variantSelection, setVariantSelection,
        variantNotes, setVariantNotes,
        products,
        categories,
        paymentMethods,
        storeSettings,
        allBills,
        openBills,
        vouchers,
        loading,
        outlets,
        activeOutletId,
        setActiveOutletId,
        activeOutlet,
        cartProductIds,
        filtered,
        subtotal,
        txDiscountAmount,
        ppnAmount,
        adminFee,
        taxAndService,
        total,
        totalPaidSoFar,
        totalProfit,
        cartCount,
        openBillsCount,
        hasEditAccess,
        remainingToPay,
        currentPaidAmount,
        change,
        doFullReset,
        addToCart,
        updateQty,
        removeFromCart,
        updateItemNotes,
        saveOpenBill,
        loadOpenBill,
        cancelOpenBill,
        handleCancelFromCart,
        handleCancelFromList,
        handleCheckout,
        processCheckoutToDb,
        handleScan,
        handleScanKeyDown,
        rp
      }}
    >
      {children}
    </CashierContext.Provider>
  );
};

export const useCashier = () => {
  const context = useContext(CashierContext);
  if (context === undefined) {
    throw new Error('useCashier must be used within a CashierProvider');
  }
  return context;
};
