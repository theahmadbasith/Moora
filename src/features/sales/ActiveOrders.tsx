import { useState, useMemo } from 'react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { toast } from 'sonner';
import {
ClipboardList,
ArrowRight,
Check,
ChefHat,
User,
Hash,
Printer,
Trash2,
Clock
} from 'lucide-react';
import { usePermissions } from '@/hooks/use-permissions';

import { useDbQuery, type Outlet, type Transaction } from '@/hooks/db-hooks';
import { startOfDay } from 'date-fns';
import { useOrderItems, useOrders } from '@/data/use-orders';
import { advanceOrder, cancelOrder, updateOrder } from '@/data/order-service';
import { isInProgress, SELF_ORDER, stageLabel } from '@/domain/kitchen';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import PrintActionModal from '@/features/sales/components/PrintActionModal';
import PaymentSuccessModal from '@/features/sales/components/PaymentSuccessModal';
import { cn, formatReceiptTable } from '@/lib/utils';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import PaymentModal from '@/features/sales/components/PaymentModal';
import { MidtransPaymentModal } from '@/features/sales/payment/MidtransPaymentModal';

const beepSound = typeof window !== 'undefined' ? new Audio('/beep.mp3') : null;
const dingSound = typeof window !== 'undefined' ? new Audio('/ding.mp3') : null;

const playSound = (type: 'beep' | 'ding') => {
  try {
    const sound = type === 'beep' ? beepSound : dingSound;
    if (sound) {
      sound.currentTime = 0; // Reset ke awal agar bisa dimainkan cepat berturut-turut
      sound.play().catch(() => {});
    }
  } catch (err) {}
};

export default function ActiveOrders() {
  const [printActionTx, setPrintActionTx] = useState<Transaction | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [billToCancel, setBillToCancel] = useState<Transaction | null>(null);

  // Payment states
  const [payingBill, setPayingBill] = useState<Transaction | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [midtransPaymentType, setMidtransPaymentType] = useState<'qris' | 'transfer' | 'e-wallet' | 'lainnya' | null>(null);
  const [checkoutDataCache, setCheckoutDataCache] = useState<{ bill: Transaction; data: any } | null>(null);

  // Success modal setelah bayar
  const [successTx, setSuccessTx] = useState<Transaction | null>(null);
  const [successPayMethodName, setSuccessPayMethodName] = useState('Tunai');

  const { canEdit } = usePermissions();
  const hasEditAccess = canEdit('activeOrders');

  // Load active cashier name from admin session
  const cashierName = useMemo(() => {
    try {
      const authData = JSON.parse(localStorage.getItem('admin_auth') || '{}');
      return authData.name || authData.username || 'Kasir';
    } catch {
      return 'Kasir';
    }
  }, []);

  // Queries
  const storeSettings = useDbQuery<any>('storeSettings')?.[0];
  const paymentMethods = useDbQuery<any>('paymentMethods') || [];

  const since = useMemo(() => startOfDay(new Date()), []);
  const { orders: transactions } = useOrders({ since });

  const openBills = useMemo(() => {
    return transactions.filter(
      (t) => t.status === 'belum lunas' || (t.status === 'lunas' && isInProgress(t.kitchenStatus))
    ).sort((a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime());
  }, [transactions]);
  const allTxItems = useOrderItems(openBills);

  // Handlers

  const confirmCancel = (bill: Transaction) => {
    setBillToCancel(bill);
    setCancelConfirmOpen(true);
  };

  const processCheckoutToDb = async (bill: Transaction, data: any) => {
    // Play beep sound immediately for fast real-time feedback
    playSound('beep');

    setIsCheckingOut(true);
    try {
      const finalTax = data.taxAndService;
      const finalTotal = data.total;
      const finalChange = data.change;
      const finalPayments = data.finalPayments;
      const primaryMethodId = data.primaryMethodId;
      const finalPaymentAmount = finalPayments.reduce((sum: number, p: any) => sum + p.amount, 0);

      const txPayload = {
        tax_and_service: finalTax,
        tax_amount: data.taxAmount,
        admin_fee: data.adminFee,
        total: finalTotal,
        payment_method_id: primaryMethodId,
        payment_amount: finalPaymentAmount,
        payments: finalPayments,
        change: finalChange,
        customer_name: data.customerName || null,
        table_number: data.tableNumber || null,
        remarks: data.remarks || null,
        status: 'lunas',
        cashier_name: cashierName,
        closed_at: new Date().toISOString(),
        // Pesanan web yang dibayar di kasir baru dikerjakan setelah lunas.
        ...(bill.kitchenStatus === 'pending' ? { kitchen_status: 'diproses', kitchen_at: new Date().toISOString() } : {}),
      };

      await updateOrder(bill.id!, txPayload);

      // Play local ding sound
      playSound('ding');

      toast.success('Pembayaran berhasil disimpan!');
      setPayingBill(null);

      // Buka modal sukses dengan data transaksi yang sudah diupdate
      const updatedBill: Transaction = {
        ...bill,
        ...txPayload,
        paymentMethodId: primaryMethodId,
        paymentAmount: finalPaymentAmount,
        payments: finalPayments,
        change: finalChange,
        total: finalTotal,
        taxAndService: finalTax,
        taxAmount: data.taxAmount,
        adminFee: data.adminFee,
        status: 'lunas',
        customerName: data.customerName || bill.customerName || null,
        tableNumber: data.tableNumber || bill.tableNumber || null,
      };
      setSuccessTx(updatedBill);
      setSuccessPayMethodName(data.paymentMethodName || 'Tunai');
    } catch (e: any) {
      toast.error('Gagal menyimpan pembayaran: ' + e.message);
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleCancel = async () => {
    if (!billToCancel) return;
    try {
      await cancelOrder(billToCancel.id!, 'Pesanan dibatalkan sebelum dibayar');
      
      toast.success(`Pesanan ${billToCancel.receiptNumber} berhasil dibatalkan`);
    } catch (error) {
      toast.error('Gagal membatalkan pesanan');
      console.error('Error deleting bill:', error);
    } finally {
      setCancelConfirmOpen(false);
      setBillToCancel(null);
    }
  };

  const [activeCategory, setActiveCategory] = useState<string>('all');

  const getTableCategory = (tableNum: any): string => {
    return formatReceiptTable(tableNum);
  };

  const groupedBills = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    for (const bill of openBills) {
      const cat = getTableCategory(bill.tableNumber);
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(bill);
    }
    return groups;
  }, [openBills]);

  const sortedCategories = useMemo(() => {
    const keys = Object.keys(groupedBills);
    return keys.sort((a, b) => {
      if (a === 'Bawa Pulang') return -1;
      if (b === 'Bawa Pulang') return 1;
      
      const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });
  }, [groupedBills]);

  const outlets = useDbQuery<Outlet>('outlets');
  const hasKitchen = (bill: Transaction) => outlets.find(o => String(o.id) === String(bill.outletId))?.kitchenEnabled === true;

  const moveTo = async (bill: Transaction, stage: string) => {
    try {
      await advanceOrder(bill.id!, stage);
      toast.success(stage === 'diproses' ? `Pesanan ${bill.receiptNumber} diterima` : `Pesanan ${bill.receiptNumber} selesai`);
    } catch (e: any) { toast.error(e?.message || 'Gagal memperbarui pesanan. Coba lagi.'); }
  };

  const renderCardActions = (bill: Transaction) => {
    if (!hasEditAccess) return null;
    if (bill.status === 'lunas') {
      const waiting = hasKitchen(bill) && bill.kitchenStatus !== 'siap';
      return (
        <Button className="w-full gap-2" variant={waiting ? 'outline' : 'default'} disabled={waiting} onClick={() => void moveTo(bill, 'diantarkan')}>
          {waiting ? <><ChefHat className="w-4 h-4" /> Menunggu dapur</> : <><Check className="w-4 h-4" /> Sudah diserahkan</>}
        </Button>
      );
    }

    const cancelButton = (
      <Button 
        variant="outline" 
        className="flex-none px-3 text-destructive border-destructive/20 hover:bg-destructive hover:text-destructive-foreground transition-colors"
        onClick={() => confirmCancel(bill)}
        title="Batalkan Pesanan"
      >
        <Trash2 className="w-4 h-4" />
      </Button>
    );

      return (
        <div className="flex gap-2.5 w-full">
          {cancelButton}
          {bill.kitchenStatus === 'pending' && <Button variant="outline" className="flex-none px-3" title="Terima dan kerjakan sebelum dibayar" onClick={() => void moveTo(bill, 'diproses')}>Terima</Button>}
          <Button 
            className="flex-1 gap-2 bg-primary hover:bg-primary/90 shadow-md shadow-primary/20 transition-all group-hover:shadow-primary/30"
            onClick={() => setPayingBill(bill)}
          >
            Bayar
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Button>
        </div>
      );
  };

  const renderBillCard = (bill: Transaction) => (
    <Card 
      key={bill.id} 
      className="flex flex-col border-border/60 shadow-sm hover:shadow-md hover:border-primary/40 transition-all duration-300 ease-out overflow-hidden group"
    >
      {/* Card Top / Header */}
      <CardHeader className="p-5 pb-0">
        <div className="flex items-start justify-between">
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="default" className="font-mono text-xs px-2.5 py-0.5 bg-primary/10 text-primary hover:bg-primary/20 border-primary/20">
                {bill.receiptNumber}
              </Badge>
              {bill.status === 'lunas' ? (
                <Badge variant="outline" className="text-[10px] bg-green-50 text-green-700 border-green-200">Lunas</Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">Belum Lunas</Badge>
              )}
              {bill.source === SELF_ORDER && <Badge variant="outline" className="text-[10px]">Self Order</Badge>}
              {stageLabel(bill.kitchenStatus) && <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">{stageLabel(bill.kitchenStatus)}</Badge>}
            </div>
            {bill.date && (
              <div className="flex items-center text-xs font-medium text-muted-foreground">
                <Clock className="w-3.5 h-3.5 mr-1.5" />
                {format(new Date(bill.date), 'HH:mm', { locale: localeId })}
              </div>
            )}
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors" 
            onClick={() => setPrintActionTx(bill)}
            title="Pilihan Cetak"
          >
            <Printer className="w-4 h-4" />
          </Button>
        </div>
      </CardHeader>

      {/* Card Body / Detail Pesanan */}
      <CardContent className="p-5 flex-1 flex flex-col gap-3">
        <div className="space-y-2.5 flex-1">
          {bill.customerName && (
            <div className="flex items-center text-sm text-muted-foreground">
              <div className="bg-muted p-1.5 rounded-md mr-2.5 text-foreground/70">
                <User className="w-4 h-4" />
              </div>
              <span className="font-medium text-foreground truncate">{bill.customerName}</span>
            </div>
          )}
          
          {bill.tableNumber && (
            <div className="flex items-center text-sm text-muted-foreground">
              <div className="bg-muted p-1.5 rounded-md mr-2.5 text-foreground/70">
                <Hash className="w-4 h-4" />
              </div>
              <span>
                {formatReceiptTable(bill.tableNumber)}
              </span>
            </div>
          )}

          {/* ── Item List Ringkas ── */}
          {(() => {
            const items = allTxItems.filter((i: any) => String(i.transactionId) === String(bill.id));
            if (items.length === 0) return null;
            return (
              <div className="mt-2 bg-muted/40 border border-border/40 rounded-lg px-3 py-2.5 space-y-1">
                {items.map((item: any, idx: number) => (
                  <div key={idx} className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-foreground font-medium truncate flex-1">{item.productName || item.product_name || '—'}</span>
                    <span className="text-[11px] font-bold text-primary shrink-0">×{item.quantity}</span>
                  </div>
                ))}
              </div>
            );
          })()}

          {bill.remarks && (
            <div className="mt-3 text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg border border-border/50 italic relative">
              <span className="absolute -top-2 left-3 bg-card px-1 text-[10px] uppercase font-bold text-muted-foreground/70">Catatan</span>
              {bill.remarks}
            </div>
          )}
        </div>
      </CardContent>

      {/* Card Bottom / Footer */}
      <CardFooter className="px-5 pb-5 pt-0 mt-auto shrink-0 z-20 relative">
        {renderCardActions(bill)}
      </CardFooter>
    </Card>
  );

  return (
    <div className="space-y-8 pb-24 animate-in fade-in duration-500">
      {!hasEditAccess && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-xs text-amber-800 dark:text-amber-300 select-none">
          <span className="text-base shrink-0">🔒</span>
          <span><strong>Mode Lihat Saja:</strong> Anda tidak memiliki izin untuk mengelola pesanan aktif.</span>
        </div>
      )}

      {/* Category Tabs/Chips */}
      {openBills.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:-mx-6 sm:px-6 scrollbar-hide">
          <button
            onClick={() => setActiveCategory('all')}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 select-none",
              activeCategory === 'all'
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                : "bg-muted/40 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/50"
            )}
          >
            <span>Semua</span>
            <Badge 
              variant={activeCategory === 'all' ? "default" : "secondary"} 
              className={cn(
                "h-4 min-w-[16px] px-1 text-[9px] font-black rounded-full border-none flex items-center justify-center",
                activeCategory === 'all' ? "bg-white text-primary" : "bg-white/10 text-slate-300"
              )}
            >
              {openBills.length}
            </Badge>
          </button>
          
          {sortedCategories.map(cat => {
            const count = groupedBills[cat].length;
            const isSelected = activeCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 select-none",
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                    : "bg-muted/40 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                <span>{cat}</span>
                <Badge 
                  variant={isSelected ? "default" : "secondary"} 
                  className={cn(
                    "h-4 min-w-[16px] px-1 text-[9px] font-black rounded-full border-none flex items-center justify-center",
                    isSelected ? "bg-white text-primary" : "bg-white/10 text-slate-300"
                  )}
                >
                  {count}
                </Badge>
              </button>
            );
          })}
        </div>
      )}

      {/* Content Section */}
      {!openBills || openBills.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center bg-card/50 backdrop-blur-sm rounded-3xl border-2 border-dashed border-border/60">
          <div className="bg-muted p-6 rounded-full mb-4">
            <ClipboardList className="w-12 h-12 text-muted-foreground/50" />
          </div>
          <h2 className="text-2xl font-bold mb-2 tracking-tight">Tidak ada pesanan aktif</h2>
          <p className="text-muted-foreground max-w-md">
            Semua tagihan sudah lunas dan semua pesanan sudah diserahkan.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {activeCategory === 'all' ? (
            sortedCategories.map(cat => (
              <div key={cat} className="space-y-4">
                <div className="flex items-center gap-2 border-b border-border/50 pb-2">
                  <h3 className="text-sm font-black text-foreground tracking-tight">{cat}</h3>
                  <Badge variant="secondary" className="rounded-full font-extrabold px-2 py-0.5 bg-muted border border-border/40 text-[10px]">
                    {groupedBills[cat].length} Pesanan
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {groupedBills[cat].map(bill => renderBillCard(bill))}
                </div>
              </div>
            ))
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {(groupedBills[activeCategory] || []).map(bill => renderBillCard(bill))}
            </div>
          )}
        </div>
      )}

      {/* Modal Pilihan Cetak (tombol printer di card) */}
      {printActionTx && (() => {
        const txItems = allTxItems.filter((i: any) => i.transactionId === printActionTx.id);
        const payMethodName = paymentMethods.find((pm: any) => pm.id === printActionTx.paymentMethodId)?.name || 'Tunai';
        return (
          <PrintActionModal
            open={!!printActionTx}
            onClose={() => setPrintActionTx(null)}
            transaction={printActionTx}
            items={txItems}
            storeSettings={storeSettings}
            paymentMethodName={payMethodName}
            showCustomerReceipt={printActionTx.status === 'lunas'}
            showKitchenReceipt={hasKitchen(printActionTx)}
          />
        );
      })()}

      {/* Modal Sukses Pembayaran */}
      {successTx && (() => {
        const txItems = allTxItems.filter((i: any) => i.transactionId === successTx.id);
        return (
          <PaymentSuccessModal
            open={!!successTx}
            onClose={() => setSuccessTx(null)}
            transaction={successTx}
            items={txItems}
            storeSettings={storeSettings}
            paymentMethodName={successPayMethodName}
          />
        );
      })()}

      <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <AlertDialogContent className="max-w-[400px] w-[95vw] rounded-2xl p-6">
          <AlertDialogHeader>
            <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-2 mx-auto">
              <Trash2 className="w-6 h-6 text-destructive" />
            </div>
            <AlertDialogTitle className="text-center text-xl font-extrabold">Batalkan Pesanan?</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              Apakah Anda yakin ingin membatalkan pesanan dengan nomor struk <strong>{billToCancel?.receiptNumber}</strong>? Stok dikembalikan dan pembatalan tercatat di laporan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-6 sm:justify-center flex-row gap-3">
            <AlertDialogCancel className="flex-1 mt-0 rounded-xl h-11 font-bold">Batal</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleCancel} 
              className="flex-1 rounded-xl h-11 font-bold bg-destructive hover:bg-destructive/90 text-white shadow-md shadow-destructive/20"
            >
              Ya, Batalkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {payingBill && (
        <PaymentModal
          open={!!payingBill}
          onOpenChange={(open) => !open && setPayingBill(null)}
          baseTotal={Math.max(0, (payingBill.subtotal || 0) - (payingBill.discountAmount || 0))}
          outletId={payingBill.outletId}
          initialCustomerName={payingBill.customerName || ''}
          initialTableNumber={payingBill.tableNumber || ''}
          initialRemarks={payingBill.remarks || ''}
          initialPayments={payingBill.payments || []}
          paymentMethods={paymentMethods}
          isCheckingOut={isCheckingOut}
          onCheckout={(data) => {
            if (data.paymentMethodCategory && ['qris', 'transfer', 'e-wallet', 'lainnya'].includes(data.paymentMethodCategory)) {
              // Simpan bill + data ke cache, tutup PaymentModal, buka Midtrans
              const billSnapshot = payingBill;
              setCheckoutDataCache({ bill: billSnapshot, data });
              setPayingBill(null); // Tutup PaymentModal agar tidak blokir Snap
              setMidtransPaymentType(data.paymentMethodCategory as any);
            } else {
              processCheckoutToDb(payingBill, data);
            }
          }}
        />
      )}

      {midtransPaymentType && checkoutDataCache && (
        <MidtransPaymentModal
          isOpen={!!midtransPaymentType}
          paymentType={midtransPaymentType}
          amount={checkoutDataCache.data.amountToPay}
          customerName={checkoutDataCache.data.customerName}
          orderId={`TX-${checkoutDataCache.bill?.id ?? Date.now()}-${Date.now()}`}
          paymentMethod={paymentMethods?.find((m: any) => m.id === checkoutDataCache.data.primaryMethodId)}
          onSuccess={() => {
            const { bill, data } = checkoutDataCache;
            setMidtransPaymentType(null);
            setCheckoutDataCache(null);
            processCheckoutToDb(bill, data);
          }}
          onPending={() => {
            setMidtransPaymentType(null);
            setCheckoutDataCache(null);
            toast.warning('Pembayaran pending, silakan selesaikan via Midtrans.');
          }}
          onError={() => {
            setMidtransPaymentType(null);
            toast.error('Pembayaran Midtrans gagal');
          }}
          onClose={() => setMidtransPaymentType(null)}
        />
      )}
    </div>
  );
}
