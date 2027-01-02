import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Coins,
  FileText,
  Wallet,
} from 'lucide-react';
import { CircleRp, ReceiptRp } from '@/components/ui/rupiah-icons';
import ShareBar from '@/components/charts/ShareBar';
import { Button } from '@/components/ui/button';
import {
  Card,
  SectionCard,
  StatCard,
  StatusPill,
} from '@/components/ui/surface';
import type { ShiftSummary } from '@/domain/shift';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { when } from './shift-text';
import { CashMoveDialog } from './ShiftDialogs';
import ShiftReport from './ShiftReport';
import { useShiftActions, type Shift } from './use-shift';

/** Keadaan laci selama shift berjalan. */
export default function RunningShift({
  shift,
  summary,
  loading,
}: {
  shift: Shift;
  summary: ShiftSummary;
  loading: boolean;
}) {
  const { canManage } = useShiftActions();
  const [dialog, setDialog] = useState<'kas' | 'laporan' | null>(null);
  const money = (amount: number) => (loading ? '...' : rp(amount));
  const moves = shift.cashMoves ?? [];
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-x-3 gap-y-4 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-52">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Shift berjalan</h2>
            <StatusPill tone="hijau">Buka</StatusPill>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Dibuka {shift.openedBy}, {when(shift.openedAt)}
          </p>
        </div>
        <div className="grid flex-1 auto-cols-fr grid-flow-col gap-2 sm:flex-none">
          {canManage && (
            <Button
              variant="outline"
              className="h-12"
              onClick={() => setDialog('kas')}
            >
              <CircleRp />
              Kas kecil
            </Button>
          )}
          <Button
            variant="outline"
            className="h-12"
            disabled={loading}
            onClick={() => setDialog('laporan')}
          >
            <FileText />
            Laporan
          </Button>
        </div>
      </Card>

      <div
        className={cn(
          'grid grid-cols-2 gap-2.5 sm:gap-3',
          loading && 'animate-pulse',
        )}
      >
        <StatCard
          label="Uang di laci"
          icon={Wallet}
          tone="tema"
          value={money(summary.expected)}
          note="Seharusnya menurut sistem"
        />
        <StatCard
          label="Penjualan"
          icon={ReceiptRp}
          tone="hijau"
          value={money(summary.sales)}
          note={`${summary.count} transaksi`}
        />
        <StatCard
          label="Penjualan tunai"
          icon={Banknote}
          tone="ungu"
          value={money(summary.cashSales)}
          note={`Modal awal ${rp(shift.openingCash)}`}
        />
        <StatCard
          label="Kas kecil"
          icon={Coins}
          tone="kuning"
          value={money(summary.cashIn - summary.cashOut)}
          note={`Masuk ${rp(summary.cashIn)}, keluar ${rp(summary.cashOut)}`}
        />
      </div>

      {summary.methods.length > 0 && (
        <SectionCard title="Uang diterima per metode">
          <ShareBar
            label="Uang diterima per metode"
            empty=""
            rows={summary.methods.map((method) => ({
              key: String(method.id),
              label: method.name,
              value: method.amount,
              count: method.count,
            }))}
          />
        </SectionCard>
      )}

      {moves.length > 0 && (
        <SectionCard title="Catatan kas kecil" bodyClassName="py-0 sm:pb-0">
          <ul className="divide-y">
            {moves.map((move) => {
              const out = move.type === 'out';
              const Icon = out ? ArrowUpRight : ArrowDownLeft;
              return (
                <li
                  key={move.id}
                  className="flex items-center gap-3 py-3 text-sm"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-lg',
                      out
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {move.note}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {when(move.at)}, {move.by}
                    </span>
                  </span>
                  <b className="tabular-nums">
                    {out && '-'}
                    {rp(move.amount)}
                  </b>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
      {dialog === 'kas' && (
        <CashMoveDialog shift={shift} onClose={() => setDialog(null)} />
      )}
      {dialog === 'laporan' && (
        <ShiftReport
          shift={shift}
          summary={summary}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
