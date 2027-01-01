import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Check, Copy, Download, ExternalLink, Loader2, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TakeawayIcon } from '@/components/ui/TakeawayIcon';
import { serviceMode } from '@/domain/service-mode';
import { joinTable, outletTables, parseTable, selfOrderUrl, tableAreas, tableLabel, TAKEAWAY } from '@/domain/tables';
import { dbUpdate, useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { openExternal, saveFile } from '@/lib/native';
import { printHtml } from '@/lib/print-helper';
import { cn } from '@/lib/utils';
import { OutletPicker, SelfOrderOff } from './OutletBar';
import { useSelfOrderOutlet } from './use-self-order-outlet';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const clean = (name: string) => name.replace(/^\s*meja\s+/i, '').replace(/\s+-\s+/g, ' ').trim().slice(0, 40);
/** Melubangi tengah QR supaya logo tidak menutup titik datanya. */
const HOLE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function QrCard({ storeName, outletName, logo, url, table, single }: { single?: boolean; storeName: string; outletName: string; logo: string; url: string; table: string }) {
  const { area } = parseTable(table);
  return (
    <div className="flex w-[360px] flex-col items-center rounded-[28px] border border-slate-200 bg-white p-8 text-center text-slate-900">
      <p className="w-full truncate text-xl font-extrabold">{storeName}</p>
      <p className="w-full truncate text-sm text-slate-500">{outletName}</p>
      <div className="relative my-6 rounded-3xl border-2 border-slate-100 p-4">
        <QRCodeSVG value={url} size={232} level="H" imageSettings={{ src: HOLE, width: 50, height: 50, excavate: true }} />
        <img src={logo} alt="" crossOrigin="anonymous" className="absolute left-1/2 top-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white object-contain p-1" />
      </div>
      {table !== TAKEAWAY && <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{area}</p>}
      <p className="mt-1 max-w-full truncate rounded-xl bg-slate-900 px-6 py-2.5 text-2xl font-black text-white">{single ? 'Pesan di sini' : table === TAKEAWAY ? TAKEAWAY : tableLabel(table)}</p>
      <p className="mt-4 text-sm text-slate-500">Pindai untuk melihat menu dan memesan</p>
    </div>
  );
}

export default function TableQr() {
  const state = useSelfOrderOutlet();
  const { outlet, canManage } = state;
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const tables = useMemo(() => outletTables(outlet, store), [outlet, store]);
  const areas = useMemo(() => tableAreas(tables, outlet?.tableAreas), [tables, outlet]);
  const [active, setActive] = useState(TAKEAWAY);
  const [newArea, setNewArea] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ kind: 'area' | 'table'; from: string; value: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'download' | 'print' | 'all' | null>(null);
  const [copied, setCopied] = useState(false);
  const [sheet, setSheet] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (active !== TAKEAWAY && !tables.includes(active)) setActive(TAKEAWAY); }, [tables, active]);

  if (!outlet) return <SelfOrderOff hasOutlets={state.hasOutlets} />;

  const outletId = String(outlet.id);
  const url = selfOrderUrl(store?.customerUrl, outletId, active);
  const inArea = (area: string) => tables.filter(t => parseTable(t).area === area);
  // Tanpa nomor meja, satu QR dipakai bersama dan pesanan dipanggil dengan nomor antrian.
  const single = serviceMode(outlet) !== 'meja';
  const cardProps = { single, storeName: store?.storeName || 'Moora POS', outletName: outlet.name, logo: store?.logo || '/logo.svg' };

  const save = async (next: { tables?: string[]; tableAreas?: string[] }, message: string): Promise<boolean> => {
    setBusy('save');
    try {
      // Daftar lengkap ikut disimpan supaya outlet lepas dari daftar meja toko yang lama.
      await dbUpdate('outlets', outletId, { tables: next.tables ?? tables, tableAreas: next.tableAreas ?? areas });
      toast.success(message);
      return true;
    } catch (e) { toast.error((e as Error).message); return false; } finally { setBusy(null); }
  };

  const addArea = async () => {
    const name = clean(newArea);
    if (!name) return;
    if (areas.some(a => same(a, name))) { toast.error(`Area ${name} sudah ada.`); return; }
    if (await save({ tableAreas: [...areas, name] }, `Area ${name} ditambahkan.`)) setNewArea('');
  };
  const addTable = async (area: string) => {
    const name = clean(drafts[area] ?? '');
    if (!name) return;
    const table = joinTable(area, name);
    if (inArea(area).some(t => same(parseTable(t).name, name))) { toast.error(`Meja ${name} sudah ada di ${area}.`); return; }
    if (await save({ tables: [...tables, table] }, `${tableLabel(table)} ditambahkan.`)) { setDrafts({ ...drafts, [area]: '' }); setActive(table); }
  };
  const saveEdit = async () => {
    if (!editing) return;
    const name = clean(editing.value);
    if (!name) { toast.error('Nama tidak boleh kosong.'); return; }
    if (editing.kind === 'area') {
      if (areas.some(a => a !== editing.from && same(a, name))) { toast.error(`Area ${name} sudah ada.`); return; }
      const moved = (t: string) => (parseTable(t).area === editing.from ? joinTable(name, parseTable(t).name) : t);
      if (!(await save({ tableAreas: areas.map(a => (a === editing.from ? name : a)), tables: tables.map(moved) }, 'Nama area diperbarui. Cetak ulang QR mejanya.'))) return;
      setActive(active === TAKEAWAY ? active : moved(active));
    } else {
      const { area } = parseTable(editing.from);
      const next = joinTable(area, name);
      if (tables.some(t => t !== editing.from && same(t, next))) { toast.error(`Meja ${name} sudah ada di ${area}.`); return; }
      if (!(await save({ tables: tables.map(t => (t === editing.from ? next : t)) }, 'Nama meja diperbarui. Cetak ulang QR-nya.'))) return;
      setActive(next);
    }
    setEditing(null);
  };

  const shoot = (node: HTMLElement) => toPng(node, { cacheBust: true, pixelRatio: 3, backgroundColor: '#ffffff', fontEmbedCSS: '' });
  const print = (images: string[], title: string) => printHtml(`<main>${images.map(src => `<img src="${src}">`).join('')}</main>`, title,
    '@page{margin:10mm}main{display:flex;flex-wrap:wrap;justify-content:center;gap:6mm}img{width:85mm;break-inside:avoid}');
  const run = async (kind: 'download' | 'print', work: () => Promise<void>) => {
    setBusy(kind);
    try { await work(); } catch (e) { toast.error((e as Error)?.message || 'QR gagal diproses. Coba lagi.'); } finally { setBusy(null); }
  };
  const printAll = async () => {
    setBusy('all'); setSheet(true);
    try {
      await new Promise(done => setTimeout(done, 300));
      const nodes = [...(sheetRef.current?.children ?? [])] as HTMLElement[];
      const images: string[] = [];
      for (const node of nodes) images.push(await shoot(node));
      await print(images, `QR meja ${outlet.name}`);
    } catch (e) { toast.error((e as Error)?.message || 'QR gagal dicetak. Coba lagi.'); } finally { setSheet(false); setBusy(null); }
  };

  const editor = (
    <span className="flex flex-1 gap-1.5">
      <Input autoFocus className="h-10 flex-1" value={editing?.value ?? ''} onChange={e => editing && setEditing({ ...editing, value: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void saveEdit(); if (e.key === 'Escape') setEditing(null); }} />
      <Button size="icon" className="size-10 shrink-0" aria-label="Simpan nama" disabled={busy === 'save'} onClick={() => void saveEdit()}><Check className="size-4" /></Button>
      <Button size="icon" variant="outline" className="size-10 shrink-0" aria-label="Batal" onClick={() => setEditing(null)}><X className="size-4" /></Button>
    </span>
  );

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <OutletPicker state={state} />
        {!single && <Button variant="outline" className="h-11 gap-2" disabled={!tables.length || !!busy} onClick={() => void printAll()}>{busy === 'all' ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}Cetak semua meja</Button>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_420px]">
        {single ? (
          <div className="space-y-2 rounded-2xl border bg-card p-5 text-sm leading-relaxed"><h2 className="text-base font-semibold">Satu QR untuk semua pelanggan</h2><p className="text-muted-foreground">Outlet ini tidak memakai nomor meja. Tempel QR di kasir, pintu, dan meja mana pun. Pelanggan memilih makan di tempat atau bawa pulang, lalu dipanggil dengan nomor antrian.</p><p className="text-muted-foreground">Ingin QR di tiap meja? Ubah cara melayani di Pengaturan, Fitur Outlet.</p></div>
        ) : <div className="space-y-3">
          <button type="button" onClick={() => setActive(TAKEAWAY)} aria-pressed={active === TAKEAWAY}
            className={cn('flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left', active === TAKEAWAY && 'border-primary bg-primary/5')}>
            <TakeawayIcon className="size-6 text-primary" /><span><span className="block text-sm font-semibold">{TAKEAWAY}</span><span className="block text-xs text-muted-foreground">QR tanpa nomor meja</span></span>
          </button>
          {areas.map(area => (
            <section key={area} className="rounded-2xl border bg-card">
              <header className="flex min-h-14 items-center gap-2 border-b px-4 py-2">
                {editing?.kind === 'area' && editing.from === area ? editor : (
                  <>
                    <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{area} <span className="font-normal text-muted-foreground">{inArea(area).length} meja</span></h2>
                    {canManage && <Button variant="ghost" size="icon" className="size-10" aria-label={`Ubah area ${area}`} onClick={() => setEditing({ kind: 'area', from: area, value: area })}><Pencil className="size-4" /></Button>}
                    {canManage && !inArea(area).length && areas.length > 1 && <Button variant="ghost" size="icon" className="size-10 text-destructive" aria-label={`Hapus area ${area}`} onClick={() => void save({ tableAreas: areas.filter(a => a !== area) }, `Area ${area} dihapus.`)}><Trash2 className="size-4" /></Button>}
                  </>
                )}
              </header>
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap gap-2">
                  {inArea(area).map(t => editing?.kind === 'table' && editing.from === t ? <span key={t} className="flex w-full">{editor}</span> : (
                    <span key={t} className={cn('flex h-11 max-w-full items-center rounded-xl border text-sm font-medium', active === t && 'border-primary bg-primary/10 text-primary')}>
                      <button type="button" className="h-full min-w-12 truncate px-3.5" aria-pressed={active === t} onClick={() => setActive(t)}>{tableLabel(t)}</button>
                      {canManage && active === t && <>
                        <button type="button" aria-label={`Ubah ${tableLabel(t)}`} className="grid h-full w-9 place-items-center" onClick={() => setEditing({ kind: 'table', from: t, value: parseTable(t).name })}><Pencil className="size-3.5" /></button>
                        <button type="button" aria-label={`Hapus ${tableLabel(t)}`} className="grid h-full w-9 place-items-center" onClick={() => setRemoving(t)}><X className="size-4" /></button>
                      </>}
                    </span>
                  ))}
                  {!inArea(area).length && <p className="text-sm text-muted-foreground">Belum ada meja di area ini.</p>}
                </div>
                {canManage && (
                  <div className="flex gap-2">
                    <Input className="h-11" placeholder="Nomor atau nama meja" aria-label={`Meja baru di ${area}`} value={drafts[area] ?? ''} onChange={e => setDrafts({ ...drafts, [area]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void addTable(area); }} />
                    <Button variant="outline" className="h-11 gap-2" disabled={!(drafts[area] ?? '').trim() || !!busy} onClick={() => void addTable(area)}><Plus className="size-4" />Meja</Button>
                  </div>
                )}
              </div>
            </section>
          ))}
          {canManage && (
            <div className="flex gap-2">
              <Input className="h-11 bg-card" placeholder="Area baru, misalnya Teras" aria-label="Area baru" value={newArea} onChange={e => setNewArea(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void addArea(); }} />
              <Button variant="outline" className="h-11 gap-2" disabled={!newArea.trim() || !!busy} onClick={() => void addArea()}><Plus className="size-4" />Area</Button>
            </div>
          )}
        </div>}

        <section className="space-y-4 rounded-2xl border bg-card p-4 lg:sticky lg:top-0">
          <div className="flex justify-center overflow-x-auto"><div ref={card}><QrCard {...cardProps} url={url} table={active} /></div></div>
          <div className="flex items-center gap-2 rounded-xl border bg-muted/40 p-1.5 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{url}</span>
            <Button variant="ghost" size="icon" className="size-10" aria-label="Salin tautan" onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => toast.error('Tautan gagal disalin.'))}>{copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}</Button>
            <Button variant="ghost" size="icon" className="size-10" aria-label="Buka self order" onClick={() => void openExternal(url)}><ExternalLink className="size-4" /></Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 gap-2" disabled={!!busy} onClick={() => void run('download', async () => { if (await saveFile(`QR-${outlet.code || outlet.name}-${single ? 'Outlet' : active}.png`.replace(/[^\w.-]+/g, '-'), await shoot(card.current!))) toast.success('QR disimpan.'); })}>{busy === 'download' ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}Simpan</Button>
            <Button variant="outline" className="h-11 gap-2" disabled={!!busy} onClick={() => void run('print', async () => print([await shoot(card.current!)], `QR ${active}`))}>{busy === 'print' ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}Cetak</Button>
          </div>
        </section>
      </div>

      {sheet && <div ref={sheetRef} aria-hidden className="pointer-events-none fixed left-[-9999px] top-0">{tables.map(t => <div key={t} className="w-[360px]"><QrCard {...cardProps} url={selfOrderUrl(store?.customerUrl, outletId, t)} table={t} /></div>)}</div>}

      <AlertDialog open={!!removing} onOpenChange={open => { if (!open) setRemoving(null); }}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader><AlertDialogTitle>Hapus {removing && tableLabel(removing)}?</AlertDialogTitle><AlertDialogDescription>QR yang sudah dicetak untuk meja ini tidak bisa dipakai memesan lagi.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { const t = removing!; setRemoving(null); void save({ tables: tables.filter(x => x !== t) }, 'Meja dihapus.'); }}>Hapus</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
