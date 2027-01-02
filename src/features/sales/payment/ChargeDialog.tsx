import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isDigital } from '@/domain/payment';
import type { Outlet, PaymentMethod } from '@/hooks/db-hooks';
import { convertQRIS } from '@/lib/qris-dinamis';
import { rp } from '@/lib/money';
import { createSnapToken, openSnap } from './midtrans';
import { QrisCard } from './QrisCard';

interface Props {
  method: PaymentMethod;
  amount: number;
  customerName?: string;
  outlet?: Outlet | null;
  onPaid: () => void;
  onClose: () => void;
}

/** Menagih satu pembayaran nontunai: kode QR atau rekening sendiri, atau halaman Midtrans. */
export default function ChargeDialog(props: Props) {
  return isDigital(props.method) ? (
    <MidtransCharge {...props} />
  ) : (
    <ManualCharge {...props} />
  );
}

function ManualCharge({ method, amount, outlet, onPaid, onClose }: Props) {
  const source =
    method.qrisString ||
    (method.category === 'qris' ? outlet?.qrisString : undefined);
  const qris = useMemo(() => {
    if (!source) return null;
    try {
      return convertQRIS(source, { amount });
    } catch (e) {
      console.error('[qris]', e);
      return 'salah';
    }
  }, [source, amount]);
  const copy = () =>
    navigator.clipboard.writeText(method.accountNumber ?? '').then(
      () => toast.success('Nomor disalin.'),
      () => toast.error('Nomor gagal disalin.'),
    );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>{method.name}</DialogTitle>
          <DialogDescription>
            Pastikan uang sudah masuk sebelum menekan Sudah diterima.
          </DialogDescription>
        </DialogHeader>
        <p className="text-center text-3xl font-bold tabular-nums">
          {rp(amount)}
        </p>
        {qris === 'salah' && (
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
          >
            Kode QRIS {method.name} tidak valid. Perbaiki di Pengaturan,
            Pembayaran.
          </p>
        )}
        {qris && qris !== 'salah' && (
          <div className="flex justify-center">
            <QrisCard qrisString={qris} className="h-[348px] w-[240px]" />
          </div>
        )}
        {!qris && method.category === 'qris' && (
          <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
            Kode QRIS belum diatur, jadi tunjukkan QRIS cetak milik toko.
          </p>
        )}
        {method.accountNumber && (
          <div className="flex items-center gap-3 rounded-xl border p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">
                {method.bankName || method.name}
              </p>
              <p className="break-all text-xl font-bold tabular-nums">
                {method.accountNumber}
              </p>
              {method.accountName && (
                <p className="text-sm">a.n. {method.accountName}</p>
              )}
            </div>
            <Button
              variant="outline"
              className="h-11 w-11 shrink-0 p-0"
              aria-label="Salin nomor"
              onClick={copy}
            >
              <Copy />
            </Button>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" className="h-12" onClick={onClose}>
            Kembali
          </Button>
          <Button className="h-12 flex-1 text-base" onClick={onPaid}>
            Sudah diterima
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MidtransCharge({
  method,
  amount,
  customerName,
  onPaid,
  onClose,
}: Props) {
  const [state, setState] = useState<
    'memuat' | 'terbuka' | 'menunggu' | 'gagal'
  >('memuat');
  const [error, setError] = useState('');
  const token = useRef<string | null>(null);
  const alive = useRef(true);

  const start = async () => {
    setState('memuat');
    setError('');
    try {
      // Tagihan yang sama dibuka lagi supaya pelanggan tidak membayar dua kali.
      token.current ??= await createSnapToken({
        category: method.category,
        amount,
        customerName,
      });
      if (!alive.current) return;
      setState('terbuka');
      const result = await openSnap(token.current);
      if (!alive.current) return;
      if (result === 'paid') {
        onPaid();
        return;
      }
      if (result === 'failed') {
        token.current = null;
        setError('Pembayaran ditolak Midtrans.');
        setState('gagal');
        return;
      }
      setState('menunggu');
    } catch (e) {
      if (!alive.current) return;
      setError((e as Error).message);
      setState('gagal');
    }
  };
  useEffect(() => {
    alive.current = true;
    void start();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, []);

  // Halaman Midtrans tidak bisa disentuh bila dialog ini masih terbuka.
  if (state === 'terbuka') return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && state !== 'memuat' && onClose()}
    >
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>{method.name}</DialogTitle>
          <DialogDescription>{rp(amount)} lewat Midtrans</DialogDescription>
        </DialogHeader>
        {state === 'memuat' ? (
          <div
            role="status"
            className="grid place-items-center gap-3 py-10 text-sm text-muted-foreground"
          >
            <Loader2 className="size-8 animate-spin text-primary" />
            Menyiapkan tagihan
          </div>
        ) : (
          <>
            <p
              role="alert"
              className="rounded-xl bg-muted p-4 text-sm leading-relaxed"
            >
              {state === 'gagal'
                ? error
                : 'Halaman pembayaran tertutup dan belum dinyatakan lunas. Buka lagi untuk memeriksa atau melanjutkan tagihan yang sama.'}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="h-12" onClick={onClose}>
                Metode lain
              </Button>
              <Button className="h-12 flex-1" onClick={() => void start()}>
                <RefreshCw />
                {state === 'gagal' ? 'Coba lagi' : 'Buka lagi'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
