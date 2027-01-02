import { useMemo, useState } from 'react';
import { ChevronRight, ClipboardCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState, StatusPill } from '@/components/ui/surface';
import { startOpname, type Opname as OpnameDoc } from '@/data/stock';
import { opnameSummary } from '@/domain/opname';
import { useDbTable } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { rp } from '@/lib/money';
import OpnameReport from './OpnameReport';
import OpnameSheet from './OpnameSheet';
import { OutletSelect, useStockOutlet } from './use-stock-outlet';

const when = (v: string) =>
  new Date(v).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export default function Opname() {
  const { rows, loading } = useDbTable<OpnameDoc>('stockOpnames');
  const at = useStockOutlet();
  const { canEdit, authData } = usePermissions();
  const editable = canEdit('stockOpname');
  const [openId, setOpenId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const list = useMemo(
    () =>
      rows
        .filter((o) => String(o.outletId) === String(at.outlet?.id))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [rows, at.outlet?.id],
  );
  const draft = list.find((o) => o.status === 'draft');
  const current = list.find((o) => o.id === openId);

  const start = async () => {
    setStarting(true);
    try {
      setOpenId(
        await startOpname(
          { id: String(at.outlet!.id), name: at.outlet!.name },
          authData.name || authData.username || '-',
        ),
      );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setStarting(false);
    }
  };
  if (current?.status === 'draft')
    return (
      <OpnameSheet
        opname={current}
        products={at.products}
        place={at.place}
        editable={editable}
        onClose={() => setOpenId(null)}
      />
    );
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-44 sm:max-w-xs">
          <OutletSelect {...at} onChoose={at.choose} />
        </div>
        {editable && !draft && (
          <Button
            className="h-12"
            disabled={starting || loading || !at.products.length}
            onClick={() => void start()}
          >
            {starting ? (
              <Loader2 className="animate-spin" />
            ) : (
              <ClipboardCheck />
            )}
            Mulai opname
          </Button>
        )}
      </div>
      {loading ? (
        <div
          aria-label="Memuat opname"
          className="h-60 animate-pulse rounded-2xl bg-muted"
        />
      ) : !list.length ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum pernah opname di outlet ini"
          note="Hitung barang di rak, lalu Moora membetulkan stok sesuai hitungan. Penjualan boleh tetap berjalan."
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
          {list.map((o) => {
            const s = opnameSummary(o.lines ?? []);
            const counted = Object.keys(o.counts ?? {}).length;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(o.id)}
                  className="flex min-h-16 w-full items-center gap-4 p-4 text-left text-sm hover:bg-accent"
                >
                  <span className="min-w-0 flex-1">
                    <b className="block">{when(o.startedAt)}</b>
                    <span className="text-muted-foreground">
                      {o.status === 'draft'
                        ? `${counted} barang sudah dihitung, dimulai ${o.startedBy}`
                        : `${s.counted} barang, ${s.less} kurang, ${s.more} lebih, oleh ${o.closedBy}`}
                    </span>
                  </span>
                  {o.status === 'draft' ? (
                    <StatusPill tone="tema">Lanjutkan</StatusPill>
                  ) : s.lossValue > 0 ? (
                    <span className="font-semibold tabular-nums text-destructive">
                      -{rp(s.lossValue)}
                    </span>
                  ) : (
                    <StatusPill tone="hijau">Cocok</StatusPill>
                  )}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {current?.status === 'final' && (
        <OpnameReport opname={current} onClose={() => setOpenId(null)} />
      )}
    </section>
  );
}
