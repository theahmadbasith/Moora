import { useState } from 'react';
import { Loader2, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { Card, StatusPill } from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import { countCash, DENOMINATIONS, type ShiftSummary } from '@/domain/shift';
import { digits, rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import MoneyInput from './MoneyInput';
import { gapText, gapTone } from './shift-text';
import { useShiftActions, type Shift } from './use-shift';

const MAX_PIECES = 9999;

interface Props {
  shift: Shift;
  summary: ShiftSummary;
  loading: boolean;
  onClosed: (shift: Shift) => void;
}

/** Menghitung uang laci lalu menutup shift. Selisih wajib dijelaskan. */
export default function CloseShift({
  shift,
  summary,
  loading,
  onClosed,
}: Props) {
  const { close, busy } = useShiftActions();
  const [way, setWay] = useState<'pecahan' | 'jumlah'>('pecahan');
  const [pieces, setPieces] = useState<Record<number, number>>({});
  const [typed, setTyped] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const byPiece = way === 'pecahan';
  const touched = byPiece
    ? Object.values(pieces).some(Boolean)
    : typed !== null;
  const counted = byPiece ? countCash(pieces) : (typed ?? 0);
  const gap = counted - summary.expected;

  const setPiece = (denomination: number, count: number) =>
    setPieces({
      ...pieces,
      [denomination]: Math.min(MAX_PIECES, Math.max(0, count)),
    });
  const submit = async () => {
    if (!touched && summary.expected !== 0) {
      toast.error('Hitung dulu uang di laci.');
      return;
    }
    if (gap !== 0 && !notes.trim()) {
      toast.error('Uang selisih. Tulis sebabnya di catatan.');
      return;
    }
    const cashCount = byPiece
      ? Object.fromEntries(
          Object.entries(pieces).filter(([, count]) => count > 0),
        )
      : {};
    const done = await close(shift, summary, counted, cashCount, notes.trim());
    if (done) {
      toast.success('Shift ditutup.');
      onClosed(done);
    }
  };

  return (
    <Card
      role="region"
      aria-label="Tutup shift"
      className="space-y-4 p-4 sm:p-5"
    >
      <h2 className="text-lg font-semibold">Tutup shift</h2>
      <Segmented
        fill
        label="Cara menghitung uang laci"
        value={way}
        onChange={setWay}
        options={[
          { value: 'pecahan', label: 'Per pecahan' },
          { value: 'jumlah', label: 'Jumlah saja' },
        ]}
      />

      {byPiece ? (
        <ul className="divide-y rounded-xl border">
          {DENOMINATIONS.map((denomination) => {
            const count = pieces[denomination] || 0;
            return (
              <li
                key={denomination}
                className={cn(
                  'flex items-center gap-1 py-1 pl-3.5 pr-1 text-sm',
                  count > 0 && 'bg-primary/5',
                )}
              >
                <span className="w-[4.25rem] font-semibold tabular-nums">
                  {denomination.toLocaleString('id-ID')}
                </span>
                <button
                  type="button"
                  aria-label={`Kurangi ${denomination}`}
                  disabled={!count}
                  onClick={() => setPiece(denomination, count - 1)}
                  className="grid size-11 place-items-center rounded-lg hover:bg-accent disabled:opacity-30"
                >
                  <Minus className="size-4" />
                </button>
                <input
                  aria-label={`Jumlah lembar ${denomination}`}
                  inputMode="numeric"
                  placeholder="0"
                  value={count || ''}
                  onChange={(event) =>
                    setPiece(denomination, digits(event.target.value))
                  }
                  className="h-10 w-12 rounded-lg border bg-card text-center text-base font-semibold tabular-nums outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/20"
                />
                <button
                  type="button"
                  aria-label={`Tambah ${denomination}`}
                  onClick={() => setPiece(denomination, count + 1)}
                  className="grid size-11 place-items-center rounded-lg text-primary hover:bg-accent"
                >
                  <Plus className="size-4" />
                </button>
                <span className="ml-auto pr-2 tabular-nums text-muted-foreground">
                  {count > 0 && (denomination * count).toLocaleString('id-ID')}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <MoneyInput
          id="uang-laci"
          label="Uang di laci"
          value={typed}
          onChange={setTyped}
        />
      )}

      <dl className="space-y-2 rounded-xl bg-muted/70 p-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Seharusnya</dt>
          <dd className="font-semibold tabular-nums">
            {loading ? '...' : rp(summary.expected)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Dihitung</dt>
          <dd className="font-semibold tabular-nums">{rp(counted)}</dd>
        </div>
        {touched && !loading && (
          <div
            role="status"
            className="flex items-center justify-between border-t pt-2.5 font-semibold"
          >
            <dt>Selisih</dt>
            <dd>
              <StatusPill tone={gapTone(gap)} className="h-7 text-sm">
                {gapText(gap)}
              </StatusPill>
            </dd>
          </div>
        )}
      </dl>

      {summary.unpaid > 0 && (
        <p className="rounded-xl bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200">
          {summary.unpaid} pesanan belum lunas ({rp(summary.unpaidTotal)}).
          Pesanan itu tetap terbuka untuk shift berikutnya.
        </p>
      )}
      <Field
        label={
          gap !== 0 && touched ? 'Catatan, wajib karena ada selisih' : 'Catatan'
        }
        htmlFor="catatan-shift"
      >
        <Textarea
          id="catatan-shift"
          rows={2}
          maxLength={300}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <Button
        className="h-14 w-full text-base"
        disabled={busy || loading}
        onClick={() => void submit()}
      >
        {busy && <Loader2 className="animate-spin" />}Tutup shift
      </Button>
    </Card>
  );
}
