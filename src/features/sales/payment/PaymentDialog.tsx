import { useEffect, useMemo, useState } from 'react';
import { Check, Delete, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PaymentLogo from '@/components/PaymentLogo';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CASH, isCashMethod } from '@/data/payment-methods';
import {
  cashSuggestions,
  digitalFee,
  isDigital,
  paymentState,
  shareOf,
  splitEvenly,
  type PaymentEntry,
} from '@/domain/payment';
import type { Outlet, PaymentMethod } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { openDrawer } from '@/lib/printer';
import { cn } from '@/lib/utils';
import ChargeDialog from './ChargeDialog';

export interface PayLine {
  key: string;
  name: string;
  qty: number;
  total: number;
}
interface Props {
  /** Tagihan termasuk pajak, sebelum biaya pembayaran digital. */
  due: number;
  subtotal: number;
  lines: PayLine[];
  initialPayments: PaymentEntry[];
  methods: PaymentMethod[];
  outlet?: Outlet | null;
  customerName?: string;
  busy: boolean;
  /** Dipanggil setiap ada uang masuk, supaya catatannya tidak hilang bila dialog tertutup. */
  onPayments?: (payments: PaymentEntry[]) => void;
  onSettle: (payments: PaymentEntry[]) => Promise<void>;
  onHold?: (payments: PaymentEntry[]) => Promise<void>;
  onClose: () => void;
}
type Split = 'penuh' | 'rata' | 'menu';

export default function PaymentDialog({
  due,
  subtotal,
  lines,
  initialPayments,
  methods,
  outlet,
  customerName,
  busy,
  onPayments,
  onSettle,
  onHold,
  onClose,
}: Props) {
  const choices = useMemo(
    () => (methods.some(isCashMethod) ? methods : [CASH, ...methods]),
    [methods],
  );
  const [payments, setPayments] = useState<PaymentEntry[]>(initialPayments);
  const [methodId, setMethodId] = useState(() =>
    String(
      (
        choices.find((m) => m.isDefault) ??
        choices.find(isCashMethod) ??
        choices[0]
      ).id,
    ),
  );
  const method = choices.find((m) => String(m.id) === methodId) ?? choices[0];
  const cash = isCashMethod(method);
  const [split, setSplit] = useState<Split>('penuh');
  const [people, setPeople] = useState(2);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [settledQty, setSettledQty] = useState<Record<string, number>>({});
  const [received, setReceived] = useState('');
  const [charging, setCharging] = useState(false);

  const state = paymentState(due, payments);
  const left = (l: PayLine) => l.qty - (settledQty[l.key] ?? 0);
  const pickedTotal = lines.reduce(
    (n, l) => n + (l.total / l.qty) * (picked[l.key] ?? 0),
    0,
  );
  const allPicked = lines.every((l) => (picked[l.key] ?? 0) === left(l));
  /** Yang ditagih sekarang. Orang terakhir selalu membayar seluruh sisanya. */
  const target =
    split === 'rata'
      ? splitEvenly(state.remaining, people)[0]
      : split === 'menu'
        ? allPicked
          ? state.remaining
          : Math.min(state.remaining, shareOf(due, subtotal, pickedTotal))
        : state.remaining;
  const fee = digitalFee(method, target);
  const given = digits(received);
  const handed = given || target;
  const change = Math.max(0, handed - target);

  const save = async (next: PaymentEntry[]) => {
    setPayments(next);
    onPayments?.(next);
    if (paymentState(due, next).settled) await onSettle(next);
  };
  const take = (amount: number, extraFee = 0) => {
    setReceived('');
    if (split === 'rata' && amount >= target)
      setPeople((n) => Math.max(1, n - 1));
    if (split === 'menu' && amount >= target) {
      setSettledQty((done) =>
        Object.fromEntries(
          lines.map((l) => [l.key, (done[l.key] ?? 0) + (picked[l.key] ?? 0)]),
        ),
      );
      setPicked({});
    }
    void save([
      ...payments,
      {
        methodId: method.id!,
        methodName: method.name,
        amount,
        date: new Date().toISOString(),
        ...(extraFee ? { fee: extraFee } : {}),
      },
    ]);
  };
  const pay = () => {
    if (busy) return;
    if (state.settled) {
      void onSettle(payments);
      return;
    }
    if (target <= 0) {
      toast.error('Pilih menu yang dibayar.');
      return;
    }
    if (!cash) {
      setCharging(true);
      return;
    }
    void openDrawer();
    // Kembalian hanya dicatat di pembayaran terakhir. Sebelumnya cukup dicatat uang yang tinggal di laci.
    if (target >= state.remaining) take(handed);
    else {
      if (change) toast.info(`Kembalian ${rp(change)}`, { duration: 15_000 });
      take(Math.min(handed, target));
    }
  };
  const removePayment = (index: number) => {
    const next = payments.filter((_, i) => i !== index);
    setPayments(next);
    setSettledQty({});
    onPayments?.(next);
  };

  const press = (key: string) =>
    setReceived((r) =>
      key === '<'
        ? r.slice(0, -1)
        : String(digits(r + key))
            .slice(0, 9)
            .replace(/^0$/, ''),
    );
  useEffect(() => {
    if (charging) return;
    const onKey = (e: KeyboardEvent) => {
      // Tombol yang sedang dipilih dengan keyboard tetap bekerja seperti biasa.
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        pay();
        return;
      }
      if (!cash) return;
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') press('<');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (charging)
    return (
      <ChargeDialog
        method={method}
        amount={target + fee}
        customerName={customerName}
        outlet={outlet}
        onClose={() => setCharging(false)}
        onPaid={() => {
          setCharging(false);
          take(target + fee, fee);
        }}
      />
    );

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        tabIndex={-1}
        className="flex h-[100dvh] max-h-[100dvh] max-w-4xl flex-col gap-0 overflow-hidden rounded-none p-0 outline-none sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl sm:p-0"
      >
        <DialogHeader className="shrink-0 border-b px-5 py-3.5 pr-14 text-left">
          <DialogTitle>Pembayaran</DialogTitle>
          <DialogDescription className="sr-only">
            Pilih metode, lalu terima uang dari pelanggan.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 content-start overflow-y-auto md:grid-cols-[1fr_1.15fr]">
          <div className="space-y-4 p-5 md:border-r">
            <div>
              <p className="text-sm text-muted-foreground">
                {payments.length ? 'Sisa tagihan' : 'Total tagihan'}
              </p>
              <p
                data-testid="sisa-tagihan"
                className="text-4xl font-bold tabular-nums tracking-tight"
              >
                {rp(state.remaining)}
              </p>
              {payments.length > 0 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  dari {rp(state.total)}
                </p>
              )}
            </div>
            {payments.length > 0 && (
              <ul
                aria-label="Uang diterima"
                className="divide-y rounded-xl border"
              >
                {payments.map((p, i) => (
                  <li
                    key={`${p.date}-${i}`}
                    className="flex items-center gap-2 py-1 pl-3.5 pr-1 text-sm"
                  >
                    <Check className="size-4 shrink-0 text-emerald-600" />
                    <span className="min-w-0 flex-1 truncate">
                      {p.methodName}
                    </span>
                    <b className="tabular-nums">{rp(p.amount)}</b>
                    {/* Pembayaran Midtrans sudah terjadi, jadi tidak bisa dihapus dari sini. */}
                    {!p.fee &&
                    !isDigital(
                      choices.find((m) => String(m.id) === String(p.methodId)),
                    ) ? (
                      <button
                        type="button"
                        aria-label={`Hapus pembayaran ${p.methodName} ${rp(p.amount)}`}
                        disabled={busy}
                        onClick={() => removePayment(i)}
                        className="grid h-10 w-10 place-items-center text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : (
                      <span className="h-10 w-10" />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!state.settled && (
              <div className="space-y-3">
                <div
                  role="radiogroup"
                  aria-label="Pembagian tagihan"
                  className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
                >
                  {(
                    [
                      ['penuh', 'Semua'],
                      ['rata', 'Bagi rata'],
                      ['menu', 'Per menu'],
                    ] as [Split, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={split === id}
                      onClick={() => {
                        setSplit(id);
                        setReceived('');
                      }}
                      className={cn(
                        'h-11 rounded-lg text-sm font-medium',
                        split === id
                          ? 'bg-card text-primary shadow-sm'
                          : 'text-muted-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {split === 'rata' && (
                  <div className="flex items-center justify-between rounded-xl border p-2 pl-4">
                    <span className="text-sm">
                      Belum bayar <b>{people} orang</b>
                    </span>
                    <div className="flex">
                      <button
                        type="button"
                        aria-label="Kurangi orang"
                        disabled={people <= 1}
                        onClick={() => setPeople(people - 1)}
                        className="grid h-11 w-11 place-items-center disabled:opacity-40"
                      >
                        <Minus className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Tambah orang"
                        disabled={people >= 30}
                        onClick={() => setPeople(people + 1)}
                        className="grid h-11 w-11 place-items-center disabled:opacity-40"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  </div>
                )}
                {split === 'menu' && (
                  <ul className="divide-y rounded-xl border">
                    {lines.map((l) => {
                      const max = left(l);
                      const n = picked[l.key] ?? 0;
                      return (
                        <li
                          key={l.key}
                          className={cn(
                            'flex items-center gap-2 py-1 pl-3.5 pr-1',
                            max === 0 && 'opacity-50',
                          )}
                        >
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="block truncate font-medium">
                              {l.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {max
                                ? `${rp(l.total / l.qty)}, sisa ${max}`
                                : 'Sudah dibayar'}
                            </span>
                          </span>
                          {max > 0 && (
                            <>
                              <button
                                type="button"
                                aria-label={`Kurangi ${l.name}`}
                                disabled={!n}
                                onClick={() =>
                                  setPicked({ ...picked, [l.key]: n - 1 })
                                }
                                className="grid h-11 w-10 place-items-center disabled:opacity-30"
                              >
                                <Minus className="size-4" />
                              </button>
                              <b className="w-5 text-center text-sm tabular-nums">
                                {n}
                              </b>
                              <button
                                type="button"
                                aria-label={`Pilih ${l.name}`}
                                disabled={n >= max}
                                onClick={() =>
                                  setPicked({ ...picked, [l.key]: n + 1 })
                                }
                                className="grid h-11 w-10 place-items-center text-primary disabled:opacity-30"
                              >
                                <Plus className="size-4" />
                              </button>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
          {!state.settled && (
            <div className="space-y-4 p-5 max-md:pt-0">
              <div
                role="radiogroup"
                aria-label="Metode pembayaran"
                className={cn(
                  'grid grid-cols-2 gap-2',
                  choices.length % 2 && 'sm:grid-cols-3',
                )}
              >
                {choices.map((m) => {
                  const on = String(m.id) === methodId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setMethodId(String(m.id));
                        setReceived('');
                      }}
                      className={cn(
                        'flex h-14 items-center gap-3 rounded-xl border px-3 text-left text-sm font-medium leading-tight',
                        on
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'hover:bg-accent',
                      )}
                    >
                      <PaymentLogo method={m} />
                      <span className="line-clamp-2">{m.name}</span>
                    </button>
                  );
                })}
              </div>
              {cash ? (
                <>
                  <div className="flex items-end justify-between rounded-xl bg-muted px-4 py-3">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Uang diterima
                      </p>
                      <p
                        data-testid="uang-diterima"
                        className={cn(
                          'text-2xl font-bold tabular-nums',
                          !given && 'text-muted-foreground',
                        )}
                      >
                        {rp(handed)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">
                        {handed < target ? 'Masih kurang' : 'Kembalian'}
                      </p>
                      <p
                        className={cn(
                          'text-2xl font-bold tabular-nums',
                          handed < target
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400',
                        )}
                      >
                        {rp(handed < target ? target - handed : change)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {cashSuggestions(target).map((n, i) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setReceived(String(n))}
                        className={cn(
                          'h-11 flex-1 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold tabular-nums hover:bg-accent',
                          given === n && 'border-primary text-primary',
                        )}
                      >
                        {i === 0 ? 'Uang pas' : n.toLocaleString('id-ID')}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      '1',
                      '2',
                      '3',
                      '4',
                      '5',
                      '6',
                      '7',
                      '8',
                      '9',
                      '000',
                      '0',
                      '<',
                    ].map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-label={k === '<' ? 'Hapus angka' : k}
                        onClick={() => press(k)}
                        className="grid h-12 place-items-center rounded-lg border text-lg font-semibold active:bg-accent"
                      >
                        {k === '<' ? <Delete className="size-5" /> : k}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <dl className="space-y-2 rounded-xl bg-muted p-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Tagihan</dt>
                    <dd className="tabular-nums">{rp(target)}</dd>
                  </div>
                  {fee > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">
                        Biaya {method.name}
                      </dt>
                      <dd className="tabular-nums">{rp(fee)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-2 text-base font-bold">
                    <dt>Ditagih</dt>
                    <dd className="tabular-nums">{rp(target + fee)}</dd>
                  </div>
                </dl>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-2 border-t p-4 pb-[calc(var(--sab)+1rem)]">
          {onHold && !state.settled && (
            <Button
              variant="outline"
              className="h-14 px-4"
              disabled={busy}
              onClick={() => void onHold(payments)}
            >
              {payments.length ? 'Simpan sisa' : 'Bayar nanti'}
            </Button>
          )}
          <Button
            className="h-14 min-w-0 flex-1 text-base"
            disabled={busy || (!state.settled && target <= 0)}
            onClick={pay}
          >
            {busy && <Loader2 className="animate-spin" />}
            {state.settled
              ? 'Selesaikan'
              : cash
                ? `Terima ${rp(Math.min(handed, target))}`
                : `Tagih ${rp(target + fee)}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
