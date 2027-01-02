import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Opname } from '@/data/stock';
import { lineGap, opnameSummary } from '@/domain/opname';
import { readReceiptConfig } from '@/domain/receipt';
import { Paper, Row, Rule } from '@/features/sales/components/ReceiptPaper';
import SlipActions from '@/features/sales/components/SlipActions';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { rp } from '@/lib/money';
import { receiptPrinter } from '@/lib/printer';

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

export default function OpnameReport({
  opname: o,
  onClose,
}: {
  opname: Opname;
  onClose: () => void;
}) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const lines = o.lines ?? [];
  const s = opnameSummary(lines);
  const gaps = lines
    .filter((l) => lineGap(l) !== 0)
    .sort((a, b) => lineGap(a) * a.hpp - lineGap(b) * b.hpp);
  const slip = useSlip(
    `Opname-${o.outletName.replace(/\W+/g, '-')}-${o.startedAt.slice(0, 10)}`,
    receiptPrinter,
    `Stok opname ${o.outletName} ${time(o.closedAt)}. ${s.counted} barang, ${s.less} kurang, ${s.more} lebih. Nilai kurang ${rp(s.lossValue)}.`,
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>Hasil opname</DialogTitle>
          <DialogDescription>
            {o.outletName}, {time(o.closedAt)}
          </DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Hasil stok opname"
          tabIndex={0}
          className="-mx-2 min-h-0 flex-1 overflow-auto rounded-xl bg-muted p-3"
        >
          <Paper ref={slip.ref} config={readReceiptConfig(store)}>
            <div className="text-center">
              <p className="text-[1.35em] font-bold">
                {store?.storeName || 'Moora'}
              </p>
              <p>{o.outletName}</p>
              <p className="mt-1 font-bold">STOK OPNAME</p>
            </div>
            <Rule />
            <Row label="Mulai" value={time(o.startedAt)} />
            <Row label="Selesai" value={time(o.closedAt)} />
            <Row label="Oleh" value={o.closedBy} />
            <Rule />
            <Row label="Dihitung" value={s.counted} />
            <Row label="Cocok" value={s.matched} />
            <Row label="Kurang" value={s.less} />
            <Row label="Lebih" value={s.more} />
            <Row label="Nilai kurang" value={rp(s.lossValue)} bold />
            {s.gainValue > 0 && (
              <Row label="Nilai lebih" value={rp(s.gainValue)} />
            )}
            {gaps.length > 0 && (
              <>
                <Rule />
                <p className="font-bold uppercase">Selisih</p>
                {gaps.map((l) => (
                  <div key={l.productId} className="mb-1">
                    <p>{l.productName}</p>
                    <Row
                      label={`Sistem ${l.system}, fisik ${l.counted}`}
                      value={`${lineGap(l) > 0 ? '+' : ''}${lineGap(l)}`}
                      bold
                    />
                  </div>
                ))}
              </>
            )}
            {o.notes && (
              <>
                <Rule />
                <p>Catatan: {o.notes}</p>
              </>
            )}
            <Rule />
            <div className="grid grid-cols-2 pt-1 text-center">
              <span>
                Petugas
                <br />
                <br />
                <br />
                (............)
              </span>
              <span>
                Mengetahui
                <br />
                <br />
                <br />
                (............)
              </span>
            </div>
          </Paper>
        </div>
        <SlipActions slip={slip} />
      </DialogContent>
    </Dialog>
  );
}
