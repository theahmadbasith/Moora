import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  LayoutGrid,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Card,
  SectionCard,
  StatusPill,
  Toolbar,
} from '@/components/ui/surface';
import { TakeawayIcon } from '@/components/ui/TakeawayIcon';
import { serviceMode } from '@/domain/service-mode';
import {
  parseTable,
  selfOrderUrl,
  tableLabel,
  TAKEAWAY,
} from '@/domain/tables';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { useMedia } from '@/hooks/use-media';
import { openExternal, saveFile } from '@/lib/native';
import { printHtml } from '@/lib/print-helper';
import { cn } from '@/lib/utils';
import { OutletPicker, SelfOrderOff } from '../OutletBar';
import { useSelfOrderOutlet } from '../use-self-order-outlet';
import { readStyle } from './qr-style';
import QrCard from './QrCard';
import QrStyleDialog from './QrStyleDialog';
import TableDialog, { type Editing } from './TableDialogs';
import { useTableList } from './use-table-list';

type Work = 'simpan' | 'cetak' | 'cetak-semua';

const shoot = (node: HTMLElement) =>
  toPng(node, {
    cacheBust: true,
    pixelRatio: 3,
    backgroundColor: '#ffffff',
    fontEmbedCSS: '',
  });
const printCards = (images: string[], title: string) =>
  printHtml(
    `<main>${images.map((source) => `<img src="${source}">`).join('')}</main>`,
    title,
    '@page{margin:10mm}main{display:flex;flex-wrap:wrap;justify-content:center;gap:6mm}img{width:85mm;break-inside:avoid}',
  );

export default function TableQr() {
  const state = useSelfOrderOutlet();
  const { outlet, canManage } = state;
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const list = useTableList(outlet, store);
  const desktop = useMedia('(min-width: 1024px)');
  const [active, setActive] = useState(TAKEAWAY);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [styling, setStyling] = useState(false);
  const [work, setWork] = useState<Work | null>(null);
  const [copied, setCopied] = useState(false);
  /** Kartu yang sedang disiapkan untuk dicetak sekaligus. */
  const [batch, setBatch] = useState<string[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const batchBox = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (active !== TAKEAWAY && !list.tables.includes(active))
      setActive(TAKEAWAY);
  }, [list.tables, active]);

  if (!outlet) return <SelfOrderOff hasOutlets={state.hasOutlets} />;

  const outletId = String(outlet.id);
  const url = selfOrderUrl(store?.customerUrl, outletId, active);
  // Tanpa nomor meja, satu QR dipakai bersama dan pesanan dipanggil dengan nomor antrian.
  const single = serviceMode(outlet) !== 'meja';
  const look = {
    single,
    style: readStyle(outlet.qrCard),
    storeName: store?.storeName || 'Moora POS',
    outletName: outlet.name,
    logo: store?.logo || '/logo.svg',
  };
  const shownName = single
    ? 'QR outlet'
    : active === TAKEAWAY
      ? TAKEAWAY
      : `${tableLabel(active)}, ${parseTable(active).area}`;

  const choose = (table: string) => {
    setActive(table);
    // Di layar sempit pratinjaunya berada di bawah daftar.
    if (!desktop)
      requestAnimationFrame(() =>
        preview.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      );
  };
  const run = async (kind: Work, job: () => Promise<void>) => {
    setWork(kind);
    try {
      await job();
    } catch (error) {
      toast.error((error as Error)?.message || 'QR gagal diproses. Coba lagi.');
    } finally {
      setBatch([]);
      setWork(null);
    }
  };
  const savePicture = async () => {
    const name =
      `QR-${outlet.code || outlet.name}-${single ? 'Outlet' : active}.png`.replace(
        /[^\w.-]+/g,
        '-',
      );
    if (await saveFile(name, await shoot(card.current!)))
      toast.success('QR disimpan.');
  };
  const printMany = async (tables: string[], title: string) => {
    setBatch(tables);
    // Menunggu kartu dan logonya tergambar di luar layar sebelum difoto.
    await new Promise((done) => setTimeout(done, 300));
    const images: string[] = [];
    for (const node of [...(batchBox.current?.children ?? [])] as HTMLElement[])
      images.push(await shoot(node));
    await printCards(images, title);
  };
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => toast.error('Tautan gagal disalin.'),
    );
  const spinner = <Loader2 className="animate-spin" />;

  return (
    <div className="pb-10">
      <Toolbar>
        <div
          className={cn(
            'sm:w-64',
            (single || !canManage) && 'col-span-2',
            !single && canManage && 'max-sm:col-span-2',
          )}
        >
          <OutletPicker state={state} />
        </div>
        {canManage && (
          <Button
            variant="outline"
            className={cn('h-12 sm:ml-auto', single && 'max-sm:col-span-2')}
            onClick={() => setStyling(true)}
          >
            <Palette />
            Tampilan kartu
          </Button>
        )}
        {!single && (
          <Button
            variant="outline"
            className={cn('h-12', !canManage && 'max-sm:col-span-2 sm:ml-auto')}
            disabled={!list.tables.length || !!work}
            onClick={() =>
              void run('cetak-semua', () =>
                printMany(list.tables, `QR meja ${outlet.name}`),
              )
            }
          >
            {work === 'cetak-semua' && batch.length === list.tables.length ? (
              spinner
            ) : (
              <Printer />
            )}
            Cetak semua
          </Button>
        )}
      </Toolbar>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
        {single ? (
          <SectionCard title="Satu QR untuk semua pelanggan" icon={QrCode}>
            <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">
              <p>
                Outlet ini tidak memakai nomor meja. Tempel QR di kasir, pintu,
                dan meja mana pun. Pelanggan memilih makan di tempat atau bawa
                pulang, lalu dipanggil dengan nomor antrian.
              </p>
              <p>
                Ingin QR di tiap meja? Ubah cara melayani di Pengaturan, Fitur
                Outlet.
              </p>
            </div>
          </SectionCard>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              aria-pressed={active === TAKEAWAY}
              onClick={() => choose(TAKEAWAY)}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition-colors',
                active === TAKEAWAY
                  ? 'border-primary bg-primary/5 ring-1 ring-primary'
                  : 'hover:border-primary/40',
              )}
            >
              <span
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <TakeawayIcon className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{TAKEAWAY}</span>
                <span className="block text-sm text-muted-foreground">
                  QR tanpa nomor meja
                </span>
              </span>
              <QrCode
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            </button>

            {list.areas.map((area) => {
              const tables = list.inArea(area);
              return (
                <Card
                  key={area}
                  role="group"
                  aria-label={area}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-1 border-b py-2 pl-4 pr-2">
                    <h2 className="min-w-0 truncate font-semibold">{area}</h2>
                    <StatusPill className="ml-1.5 mr-auto">
                      {tables.length} meja
                    </StatusPill>
                    {tables.length > 0 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label={`Cetak QR ${area}`}
                        disabled={!!work}
                        onClick={() =>
                          void run('cetak-semua', () =>
                            printMany(tables, `QR ${area} ${outlet.name}`),
                          )
                        }
                      >
                        <Printer />
                      </Button>
                    )}
                    {canManage && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label={`Ubah area ${area}`}
                        onClick={() => setEditing({ kind: 'ubah-area', area })}
                      >
                        <Pencil />
                      </Button>
                    )}
                    {canManage && !tables.length && list.areas.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 text-destructive hover:text-destructive"
                        aria-label={`Hapus area ${area}`}
                        onClick={() => void list.removeArea(area)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2 p-3.5">
                    {tables.map((table) => (
                      <button
                        key={table}
                        type="button"
                        aria-pressed={active === table}
                        aria-label={tableLabel(table)}
                        onClick={() => choose(table)}
                        className={cn(
                          'flex h-16 min-w-0 flex-col items-center justify-center rounded-xl border px-2 text-sm font-semibold transition-colors',
                          active === table
                            ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                            : 'hover:border-primary/40 hover:bg-accent',
                        )}
                      >
                        <QrCode
                          aria-hidden="true"
                          className={cn(
                            'mb-1 size-4',
                            active !== table && 'text-muted-foreground',
                          )}
                        />
                        <span className="max-w-full truncate">
                          {tableLabel(table)}
                        </span>
                      </button>
                    ))}
                    {canManage && (
                      <button
                        type="button"
                        aria-label={`Tambah meja di ${area}`}
                        onClick={() =>
                          setEditing({ kind: 'tambah-meja', area })
                        }
                        className="flex h-16 flex-col items-center justify-center rounded-xl border border-dashed text-sm font-medium text-primary hover:border-primary hover:bg-primary/5"
                      >
                        <Plus aria-hidden="true" className="mb-0.5 size-5" />
                        Meja
                      </button>
                    )}
                    {!tables.length && !canManage && (
                      <p className="col-span-full py-3 text-sm text-muted-foreground">
                        Belum ada meja di area ini.
                      </p>
                    )}
                  </div>
                </Card>
              );
            })}
            {canManage && (
              <Button
                variant="outline"
                className="h-12 w-full border-dashed"
                onClick={() => setEditing({ kind: 'tambah-area' })}
              >
                <LayoutGrid />
                Tambah area
              </Button>
            )}
          </div>
        )}

        <Card
          ref={preview}
          className="scroll-mt-3 space-y-3.5 p-4 lg:sticky lg:top-0"
        >
          <div className="flex min-h-11 items-center gap-1">
            <h2 className="min-w-0 flex-1 truncate font-semibold">
              {shownName}
            </h2>
            {canManage && !single && active !== TAKEAWAY && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Ubah ${tableLabel(active)}`}
                  onClick={() =>
                    setEditing({ kind: 'ubah-meja', table: active })
                  }
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-destructive hover:text-destructive"
                  aria-label={`Hapus ${tableLabel(active)}`}
                  onClick={() => setRemoving(active)}
                >
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
          {/* Kartu berukuran tetap 360 piksel untuk dicetak. Di layar tampil 78 persen supaya muat di ponsel terkecil. */}
          <div className="flex h-[27.5rem] items-center justify-center overflow-hidden rounded-xl bg-muted/60">
            <div className="shrink-0 scale-[0.78]">
              <div ref={card}>
                <QrCard {...look} url={url} table={active} />
              </div>
            </div>
          </div>
          <div className="flex items-center rounded-xl border bg-muted/40 pl-3.5">
            <span className="min-w-0 flex-1 truncate font-mono text-xs">
              {url}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Salin tautan"
              onClick={() => void copy()}
            >
              {copied ? <Check className="text-emerald-600" /> : <Copy />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Buka self order"
              onClick={() => void openExternal(url)}
            >
              <ExternalLink />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              className="h-12"
              disabled={!!work}
              onClick={() => void run('simpan', savePicture)}
            >
              {work === 'simpan' ? spinner : <Download />}Simpan
            </Button>
            <Button
              variant="outline"
              className="h-12"
              disabled={!!work}
              onClick={() =>
                void run('cetak', async () =>
                  printCards([await shoot(card.current!)], `QR ${shownName}`),
                )
              }
            >
              {work === 'cetak' ? spinner : <Printer />}Cetak
            </Button>
          </div>
        </Card>
      </div>

      {batch.length > 0 && (
        <div
          ref={batchBox}
          aria-hidden="true"
          className="pointer-events-none fixed left-[-9999px] top-0"
        >
          {batch.map((table) => (
            <div key={table} className="w-[360px]">
              <QrCard
                {...look}
                url={selfOrderUrl(store?.customerUrl, outletId, table)}
                table={table}
              />
            </div>
          ))}
        </div>
      )}
      {editing && (
        <TableDialog
          editing={editing}
          list={list}
          onDone={(table) => {
            setEditing(null);
            if (table) setActive(table);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {styling && (
        <QrStyleDialog
          outletId={outletId}
          card={{ ...look, url, table: active }}
          onClose={() => setStyling(false)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={`Hapus ${tableLabel(removing)}?`}
          note="QR yang sudah dicetak untuk meja ini tidak bisa dipakai memesan lagi."
          onConfirm={async () => {
            await list.removeTable(removing);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
