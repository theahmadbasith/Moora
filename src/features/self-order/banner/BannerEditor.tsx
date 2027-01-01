import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, Loader2, Redo2, Undo2 } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import BannerView from '@/components/BannerView';
import ConfirmDialog from '@/components/ConfirmDialog';
import { PageSkeleton } from '@/components/SkeletonLoaders';
import { Button } from '@/components/ui/button';
import { useOutletScope } from '@/data/scope';
import { NEW_BANNER, bannerRow, change, plainText, readBanner, redo, safeLink, undo, type BannerDesign, type TextPart, type Timeline } from '@/domain/banner';
import { dbInsert, dbUpdate, dbUploadFile, useDbQuery, type Banner, type Outlet } from '@/hooks/db-hooks';
import { useBackClose } from '@/lib/back';
import { compressImage } from '@/lib/image-utils';
import { cn } from '@/lib/utils';
import { BackgroundPanel, StickerPanel, TextPanel } from './panels';

const LIST = '/admin/self-order/banners';
const SNAP = [8, 50, 92];
const TABS = [['teks', 'Teks'], ['latar', 'Latar'], ['gambar', 'Gambar']] as const;
type Tab = (typeof TABS)[number][0];

const between = (n: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
const snap = (n: number) => SNAP.find(p => Math.abs(p - n) < 1.5) ?? n;

export default function BannerEditor() {
  const { id } = useParams();
  const banners = useDbQuery<Banner>('banners');
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 6000); return () => clearTimeout(t); }, []);
  const row = banners.find(b => String(b.id) === id);
  if (id !== 'new' && !row) return late ? <Navigate to={LIST} replace /> : <PageSkeleton />;
  return <Editor key={id} row={row} />;
}

function Editor({ row }: { row?: Banner }) {
  const navigate = useNavigate();
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const [time, setTime] = useState<Timeline<BannerDesign>>(() => ({ past: [], now: row ? readBanner(row) : NEW_BANNER, next: [] }));
  const [outletId, setOutletId] = useState(String((row ? row.outletId : scope) ?? ''));
  const [tab, setTab] = useState<Tab>('teks');
  const [selected, setSelected] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const design = time.now;
  const dirty = time.past.length > 0 || outletId !== String((row ? row.outletId : scope) ?? '');
  const set = (part: Partial<BannerDesign> | ((d: BannerDesign) => Partial<BannerDesign>), tag?: string) => setTime(t => change(t, { ...t.now, ...(typeof part === 'function' ? part(t.now) : part) }, tag));
  const leave = () => (dirty ? setLeaving(true) : navigate(LIST));
  useBackClose(dirty && !leaving, () => setLeaving(true));

  const onDown = (e: PointerEvent, layer: string, size: boolean) => {
    e.stopPropagation();
    e.preventDefault();
    const box = canvas.current!.getBoundingClientRect();
    const sticker = design.stickers.find(s => s.id === layer);
    const start = sticker ?? design.places[layer as TextPart];
    const wide = sticker ? sticker.scale * 20 : design.places[layer as TextPart].w;
    const tag = `geser-${crypto.randomUUID()}`;
    const from = { x: e.clientX, y: e.clientY };
    setSelected(layer);
    setTab(sticker ? 'gambar' : 'teks');
    const onMove = (m: globalThis.PointerEvent) => {
      const dx = ((m.clientX - from.x) / box.width) * 100;
      const dy = ((m.clientY - from.y) / box.height) * 100;
      // Ketukan kecil hanya memilih lapisan.
      if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < 4) return;
      const width = between(wide + dx * (sticker ? 2 : 1), sticker ? 4 : 10, sticker ? 100 : 96);
      const place = size ? (sticker ? { scale: width / 20 } : { w: width }) : { x: between(snap(start.x + dx), 0, 100), y: between(snap(start.y + dy), 0, 100) };
      set(d => (sticker ? { stickers: d.stickers.map(s => (s.id === layer ? { ...s, ...place } : s)) } : { places: { ...d.places, [layer]: { ...d.places[layer as TextPart], ...place } } }), tag);
    };
    const onEnd = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onEnd); window.removeEventListener('pointercancel', onEnd); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const save = async () => {
    if (!plainText(design.title)) { setTab('teks'); return void toast.error('Isi judul bannernya.'); }
    if (design.link.trim() && !safeLink(design.link)) { setTab('teks'); return void toast.error('Tautan tombol harus alamat web, misalnya https://contoh.id.'); }
    if (design.bgType === 'image' && !design.imageUrl) { setTab('latar'); return void toast.error('Pilih gambar latarnya, atau pakai warna.'); }
    setBusy(true);
    try {
      // Gambar baru diunggah di sini, satu kali, supaya isi database tetap kecil.
      const online = async (url: string) => (url.startsWith('data:') ? dbUploadFile('banners', await compressImage(await (await fetch(url)).blob(), 0.5)) : url);
      const ready = { ...design, imageUrl: await online(design.imageUrl), stickers: await Promise.all(design.stickers.map(async s => ({ ...s, imageUrl: await online(s.imageUrl) }))) };
      const data = { ...bannerRow(ready), outletId: outletId || null };
      await (row ? dbUpdate('banners', row.id!, data) : dbInsert('banners', { ...data, isActive: true, createdAt: new Date().toISOString() }));
      toast.success('Banner disimpan.');
      navigate(LIST);
    } catch (e) { toast.error((e as Error).message || 'Banner gagal disimpan.', { description: 'Mengunggah gambar memerlukan internet.' }); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="flex flex-wrap items-center gap-2 border-b bg-card p-2">
        <Button variant="ghost" className="size-11 p-0" aria-label="Kembali" onClick={leave}><ArrowLeft /></Button>
        <h1 className="mr-auto hidden font-semibold sm:block">{row ? 'Ubah banner' : 'Banner baru'}</h1>
        <Button variant="ghost" className="size-11 p-0" aria-label="Urungkan" disabled={!time.past.length} onClick={() => setTime(undo)}><Undo2 /></Button>
        <Button variant="ghost" className="size-11 p-0" aria-label="Ulangi" disabled={!time.next.length} onClick={() => setTime(redo)}><Redo2 /></Button>
        {!scope && <select aria-label="Tampil di outlet" className="h-11 min-w-0 max-w-44 flex-1 rounded-lg border bg-card px-3 text-sm sm:flex-none" value={outletId} onChange={e => setOutletId(e.target.value)}><option value="">Semua outlet</option>{outlets.map(o => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}</select>}
        <Button className="h-11" disabled={busy} onClick={() => void save()}>{busy && <Loader2 className="animate-spin" />}Simpan</Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="shrink-0 bg-muted p-3 sm:p-6 lg:flex lg:flex-1 lg:flex-col lg:justify-center" onPointerDown={() => setSelected(null)}>
          <div ref={canvas} className="mx-auto w-full max-w-2xl lg:max-w-5xl"><BannerView design={design} className="rounded-2xl shadow-lg" edit={{ selected, onDown }} /></div>
          <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block">Ketuk bagian banner untuk memilih, geser untuk memindahkan, tarik bulatan biru untuk mengubah ukuran.</p>
        </div>
        <aside className="flex min-h-0 flex-1 flex-col border-t bg-card lg:max-w-sm lg:border-l lg:border-t-0">
          <div role="tablist" className="grid grid-cols-3 border-b">{TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={cn('h-12 border-b-2 border-transparent text-sm font-medium text-muted-foreground', tab === key && 'border-primary text-foreground')}>{label}</button>)}</div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-sm">
            {tab === 'teks' && <TextPanel design={design} set={set} />}
            {tab === 'latar' && <BackgroundPanel design={design} set={set} />}
            {tab === 'gambar' && <StickerPanel design={design} set={set} selected={selected} onSelect={setSelected} />}
          </div>
        </aside>
      </div>
      {leaving && <ConfirmDialog title="Keluar tanpa menyimpan?" note="Perubahan pada banner ini akan hilang." action="Keluar" onConfirm={async () => navigate(LIST)} onClose={() => setLeaving(false)} />}
    </div>
  );
}
