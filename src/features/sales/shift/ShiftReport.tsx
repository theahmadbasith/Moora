import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { channelName } from '@/domain/channels';
import { readReceiptConfig } from '@/domain/receipt';
import { DENOMINATIONS, type ShiftSummary } from '@/domain/shift';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { rp } from '@/lib/money';
import { receiptPrinter } from '@/lib/printer';
import { Paper, Row, Rule } from '../components/ReceiptPaper';
import SlipActions from '../components/SlipActions';
import type { Shift } from './use-shift';

const time = (v?: string) =>
  v
    ? new Date(v)
        .toLocaleString('id-ID', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
        .replace(',', '')
    : '-';
const clock = (v: string) =>
  new Date(v).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
const Title = ({ children }: { children: string }) => (
  <p className="font-bold uppercase">{children}</p>
);

/** Laporan satu shift seukuran kertas struk. Sebelum ditutup, isinya laporan sementara. */
export default function ShiftReport({
  shift,
  summary: s,
  onClose,
}: {
  shift: Shift;
  summary: ShiftSummary;
  onClose: () => void;
}) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const closed = shift.status === 'closed';
  const difference = (shift.countedCash ?? 0) - s.expected;
  const date = shift.openedAt.slice(0, 10);
  const slip = useSlip(
    `Laporan-Shift-${shift.outletName.replace(/\W+/g, '-')}-${date}`,
    receiptPrinter,
    `Laporan shift ${shift.outletName} ${time(shift.openedAt)}. Penjualan ${rp(s.sales)}, ${s.count} transaksi.${closed ? ` Selisih kas ${rp(difference)}.` : ''}`,
  );
  const moves = shift.cashMoves ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>
            {closed ? 'Laporan tutup shift' : 'Laporan sementara'}
          </DialogTitle>
          <DialogDescription>
            {shift.outletName}, {time(shift.openedAt)}
          </DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Laporan shift"
          tabIndex={0}
          className="-mx-2 min-h-0 flex-1 overflow-auto rounded-xl bg-muted p-3"
        >
          <Paper ref={slip.ref} config={readReceiptConfig(store)}>
            <div className="text-center">
              <p className="text-[1.35em] font-bold">
                {store?.storeName || 'Moora'}
              </p>
              <p>{shift.outletName}</p>
              <p className="mt-1 font-bold">
                {closed ? 'LAPORAN TUTUP SHIFT' : 'LAPORAN SEMENTARA'}
              </p>
            </div>
            <Rule />
            <Row label="Buka" value={time(shift.openedAt)} />
            <Row label="Oleh" value={shift.openedBy} />
            {closed && (
              <>
                <Row label="Tutup" value={time(shift.closedAt)} />
                <Row label="Oleh" value={shift.closedBy} />
              </>
            )}
            <Rule />
            <Title>Penjualan</Title>
            <Row label="Transaksi lunas" value={s.count} />
            <Row label="Item terjual" value={s.items} />
            <Row label="Rata-rata" value={rp(s.average)} />
            {s.discount > 0 && <Row label="Potongan" value={rp(s.discount)} />}
            {s.tax > 0 && (
              <Row label={store?.taxName || 'PPN'} value={rp(s.tax)} />
            )}
            <Row label="Total" value={rp(s.sales)} bold />
            <Rule />
            <Title>Uang diterima</Title>
            {s.methods.length ? (
              s.methods.map((m) => (
                <Row
                  key={m.id}
                  label={`${m.name} (${m.count})`}
                  value={rp(m.amount)}
                />
              ))
            ) : (
              <p>Belum ada</p>
            )}
            {s.channels.length > 0 && (
              <>
                <Rule />
                <Title>Ojek online</Title>
                {s.channels.map((c) => (
                  <Row
                    key={c.id}
                    label={`${channelName(c.id) ?? c.id} (${c.count})`}
                    value={rp(c.amount)}
                  />
                ))}
              </>
            )}
            <Rule />
            <Title>Kas laci</Title>
            <Row label="Modal awal" value={rp(shift.openingCash)} />
            <Row label="Penjualan tunai" value={rp(s.cashSales)} />
            <Row label="Kas masuk" value={rp(s.cashIn)} />
            <Row label="Kas keluar" value={`-${rp(s.cashOut)}`} />
            {!!s.cashRefunds && (
              <Row label="Dikembalikan" value={`-${rp(s.cashRefunds)}`} />
            )}
            <Row label="Seharusnya" value={rp(s.expected)} bold />
            {closed && (
              <>
                <Row label="Dihitung" value={rp(shift.countedCash)} bold />
                <Row
                  label="Selisih"
                  value={difference === 0 ? 'Pas' : rp(difference)}
                  bold
                />
              </>
            )}
            {moves.length > 0 && (
              <>
                <Rule />
                <Title>Rincian kas kecil</Title>
                {moves.map((m) => (
                  <Row
                    key={m.id}
                    label={`${clock(m.at)} ${m.note}`}
                    value={`${m.type === 'out' ? '-' : ''}${rp(m.amount)}`}
                  />
                ))}
              </>
            )}
            {closed &&
              shift.cashCount &&
              Object.keys(shift.cashCount).length > 0 && (
                <>
                  <Rule />
                  <Title>Pecahan uang</Title>
                  {DENOMINATIONS.filter((d) => shift.cashCount![d]).map((d) => (
                    <Row
                      key={d}
                      label={`${d.toLocaleString('id-ID')} x ${shift.cashCount![d]}`}
                      value={rp(d * shift.cashCount![d])}
                    />
                  ))}
                </>
              )}
            {(s.voids > 0 || s.unpaid > 0) && (
              <>
                <Rule />
                {s.voids > 0 && (
                  <Row
                    label={`Dibatalkan (${s.voids})`}
                    value={rp(s.voidTotal)}
                  />
                )}
                {s.unpaid > 0 && (
                  <Row
                    label={`Belum lunas (${s.unpaid})`}
                    value={rp(s.unpaidTotal)}
                  />
                )}
              </>
            )}
            {s.products.length > 0 && (
              <>
                <Rule />
                <Title>Menu terjual</Title>
                {s.products.slice(0, 20).map((p) => (
                  <Row key={p.name} label={p.name} value={p.quantity} />
                ))}
              </>
            )}
            {shift.notes && (
              <>
                <Rule />
                <p>Catatan: {shift.notes}</p>
              </>
            )}
            {closed && (
              <>
                <Rule />
                <div className="grid grid-cols-2 pt-1 text-center">
                  <span>
                    Kasir
                    <br />
                    <br />
                    <br />
                    (............)
                  </span>
                  <span>
                    Penerima
                    <br />
                    <br />
                    <br />
                    (............)
                  </span>
                </div>
              </>
            )}
          </Paper>
        </div>
        <SlipActions slip={slip} />
      </DialogContent>
    </Dialog>
  );
}
