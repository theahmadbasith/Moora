import { useEffect, useState } from 'react';
import { Armchair, ChevronLeft, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { stayText, tableBoard, type TableCell } from '@/domain/table-board';
import type { Transaction } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useCashier } from './use-cashier';

/** Meja yang terpakai lebih lama dari ini ditandai supaya kasir sempat menengoknya. */
const LONG_STAY = 120;
type Cell = TableCell<Transaction>;

/** Denah meja: meja kosong langsung dipilih, meja terisi membuka tagihannya. */
export default function TableBoard({ onOpened }: { onOpened: () => void }) {
  const { tables, bills, mode, outlet, draft, patch, openBill } = useCashier();
  const [open, setOpen] = useState(false);
  const [several, setSeveral] = useState<Cell | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Lama terpakai ikut bertambah selama papannya dibiarkan terbuka.
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [open]);

  if (mode !== 'meja' || !tables.length) return null;
  const areas = tableBoard(tables, bills, now, outlet?.tableAreas);
  const busy = areas
    .flatMap((area) => area.tables)
    .filter((cell) => cell.bills.length).length;

  const close = () => {
    setOpen(false);
    setSeveral(null);
  };
  const show = (bill: Transaction) => {
    if (!openBill(bill)) return;
    close();
    onOpened();
  };
  const choose = (cell: Cell) => {
    if (cell.bills.length > 1) setSeveral(cell);
    else if (cell.bills.length) show(cell.bills[0]);
    else {
      patch({ table: cell.table, channel: null });
      close();
    }
  };

  return (
    <>
      <Button
        variant="outline"
        className="h-11 shrink-0"
        onClick={() => setOpen(true)}
      >
        <Armchair />
        Meja
        <span className="text-sm font-normal tabular-nums text-muted-foreground">
          {busy}/{tables.length}
        </span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
      >
        <DialogContent className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b p-5">
            <div className="flex items-center gap-2">
              {several && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 size-10"
                  aria-label="Kembali ke semua meja"
                  onClick={() => setSeveral(null)}
                >
                  <ChevronLeft />
                </Button>
              )}
              <DialogTitle>{several ? several.label : 'Meja'}</DialogTitle>
            </div>
            <DialogDescription>
              {several
                ? `${several.bills.length} tagihan di meja ini`
                : `${busy} terisi, ${tables.length - busy} kosong`}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
            {several ? (
              <ul className="space-y-2">
                {several.bills.map((bill) => (
                  <li key={String(bill.id)}>
                    <button
                      type="button"
                      onClick={() => show(bill)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left hover:bg-accent"
                    >
                      <span className="min-w-0 truncate font-medium">
                        {bill.customerName ||
                          bill.queueNumber ||
                          bill.receiptNumber}
                      </span>
                      <b className="shrink-0 tabular-nums">
                        {rp(bill.total - (Number(bill.paymentAmount) || 0))}
                      </b>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              areas.map((area) => (
                <section key={area.area} aria-label={area.area}>
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <h3 className="font-semibold">{area.area}</h3>
                    <span className="text-sm text-muted-foreground">
                      {area.free} kosong
                    </span>
                  </div>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-2.5">
                    {area.tables.map((cell) => (
                      <li key={cell.table}>
                        <TableButton
                          cell={cell}
                          chosen={draft.table === cell.table}
                          onClick={() => choose(cell)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TableButton({
  cell,
  chosen,
  onClick,
}: {
  cell: Cell;
  chosen: boolean;
  onClick: () => void;
}) {
  const taken = cell.bills.length > 0;
  const long = cell.minutes >= LONG_STAY;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${cell.label}, ${taken ? `terisi ${stayText(cell.minutes)}, sisa ${rp(cell.due)}` : 'kosong'}`}
      aria-pressed={chosen}
      className={cn(
        'flex h-24 w-full flex-col justify-between rounded-2xl border p-3 text-left transition-colors',
        taken
          ? 'border-primary/40 bg-primary/10 hover:bg-primary/15'
          : 'border-dashed bg-card hover:border-primary/50 hover:bg-accent',
        chosen && 'border-solid border-primary ring-2 ring-primary',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <b className="truncate">{cell.label}</b>
        {cell.bills.length > 1 && (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {cell.bills.length}
          </span>
        )}
      </span>
      {taken ? (
        <span>
          <b className="block text-sm tabular-nums text-primary">
            {rp(cell.due)}
          </b>
          <span
            className={cn(
              'flex items-center gap-1 text-xs',
              long
                ? 'font-semibold text-amber-700 dark:text-amber-300'
                : 'text-muted-foreground',
            )}
          >
            <Clock aria-hidden="true" className="size-3" />
            {stayText(cell.minutes)}
          </span>
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">
          {chosen ? 'Dipilih' : 'Kosong'}
        </span>
      )}
    </button>
  );
}
