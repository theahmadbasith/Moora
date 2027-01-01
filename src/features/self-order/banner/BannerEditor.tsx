import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  Grid3x3,
  ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize,
  Palette,
  Redo2,
  Settings2,
  Shapes,
  SlidersHorizontal,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { heightOf, type BannerDesign } from '@/banner/model';
import { bannerRow, readBanner } from '@/banner/read';
import { safeLink } from '@/banner/text';
import ConfirmDialog from '@/components/ConfirmDialog';
import { PageSkeleton } from '@/components/SkeletonLoaders';
import { Button } from '@/components/ui/button';
import { useOutletScope } from '@/data/scope';
import {
  dbInsert,
  dbUpdate,
  dbUploadFile,
  useDbQuery,
  type Banner,
  type Outlet,
} from '@/hooks/db-hooks';
import { useMedia } from '@/hooks/use-media';
import { useBackClose } from '@/lib/back';
import { shareOrSaveFile } from '@/lib/native';
import { cn } from '@/lib/utils';
import {
  ElementPanel,
  PhotoPanel,
  TemplatePanel,
  TextAddPanel,
} from './editor/AddPanels';
import Inspector from './editor/Inspector';
import PreviewDialog from './editor/PreviewDialog';
import {
  BackgroundPanel,
  LayersPanel,
  SetupPanel,
  type Publish,
} from './editor/SetupPanels';
import Stage from './editor/Stage';
import { layerName } from './editor/layer-name';
import { STARTER } from './editor/templates';
import { useEditor, type PanelId } from './editor/use-editor';
import { useShortcuts } from './editor/use-shortcuts';

const LIST = '/admin/self-order/banners';
const PANELS: { id: PanelId; label: string; icon: LucideIcon }[] = [
  { id: 'templat', label: 'Templat', icon: LayoutTemplate },
  { id: 'teks', label: 'Teks', icon: Type },
  { id: 'elemen', label: 'Elemen', icon: Shapes },
  { id: 'foto', label: 'Foto', icon: ImageIcon },
  { id: 'latar', label: 'Latar', icon: Palette },
  { id: 'lapisan', label: 'Lapisan', icon: Layers },
  { id: 'atur', label: 'Atur', icon: Settings2 },
];
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3];

export default function BannerEditor() {
  const { id } = useParams();
  const banners = useDbQuery<Banner>('banners');
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 6000);
    return () => clearTimeout(timer);
  }, []);
  const row = banners.find((banner) => String(banner.id) === id);
  if (id !== 'new' && !row)
    return late ? <Navigate to={LIST} replace /> : <PageSkeleton />;
  return <Editor key={id} row={row} />;
}

/** Ruang yang tersedia untuk kanvas, supaya ukuran pas layar selalu benar saat jendela berubah. */
function useSpace() {
  const box = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) =>
      setSpace({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return [box, space] as const;
}

/** Foto baru diunggah saat menyimpan, satu kali untuk tiap foto, supaya isi database tetap kecil. */
async function uploadPhotos(design: BannerDesign): Promise<BannerDesign> {
  const sent = new Map<string, Promise<string>>();
  const online = (url: string): Promise<string> => {
    if (!url.startsWith('data:')) return Promise.resolve(url);
    if (!sent.has(url))
      sent.set(
        url,
        fetch(url)
          .then((response) => response.blob())
          .then((blob) => dbUploadFile('banners', blob)),
      );
    return sent.get(url)!;
  };
  const [background, layers] = await Promise.all([
    online(design.background.url),
    Promise.all(
      design.layers.map(async (layer) =>
        layer.kind === 'gambar'
          ? { ...layer, url: await online(layer.url) }
          : layer,
      ),
    ),
  ]);
  return {
    ...design,
    background: { ...design.background, url: background },
    layers,
  };
}

function Editor({ row }: { row?: Banner }) {
  const navigate = useNavigate();
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  const editor = useEditor(() => (row ? readBanner(row) : STARTER()));
  const { design, layers, panel } = editor;
  const [publish, setPublish] = useState<Publish>({
    outletId: String((row ? row.outletId : scope) ?? ''),
    startsAt: row?.startsAt ?? null,
    endsAt: row?.endsAt ?? null,
  });
  const [changedPublish, setChangedPublish] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [preview, setPreview] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState<'simpan' | 'unduh' | null>(null);
  const [box, space] = useSpace();
  const wide = useMedia('(min-width: 1280px)');
  const dirty = editor.dirty || changedPublish;
  const leave = () => (dirty ? setLeaving(true) : navigate(LIST));
  useBackClose(dirty && !leaving, () => setLeaving(true));

  const fit = Math.max(
    120,
    Math.min(space.width, space.height / heightOf(design.ratio)),
  );
  const width = fit * zoom;
  const step = (way: 1 | -1) =>
    setZoom(
      (current) =>
        (way > 0
          ? ZOOMS.find((value) => value > current)
          : [...ZOOMS].reverse().find((value) => value < current)) ?? current,
    );

  const save = async () => {
    if (busy) return;
    const broken = design.layers.find(
      (layer) =>
        layer.kind === 'tombol' &&
        layer.target.to === 'web' &&
        !safeLink(layer.target.url),
    );
    if (!design.name.trim()) {
      editor.openPanel('atur');
      toast.error('Isi nama bannernya dulu.');
      return;
    }
    if (broken) {
      editor.select([broken.id]);
      toast.error(
        'Tautan tombol harus alamat web, misalnya https://contoh.id.',
      );
      return;
    }
    if (
      publish.startsAt &&
      publish.endsAt &&
      publish.endsAt < publish.startsAt
    ) {
      editor.openPanel('atur');
      toast.error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      return;
    }
    setBusy('simpan');
    try {
      const data = {
        ...bannerRow(await uploadPhotos(design)),
        outletId: publish.outletId || null,
        startsAt: publish.startsAt,
        endsAt: publish.endsAt,
      };
      await (row
        ? dbUpdate('banners', row.id!, data)
        : dbInsert('banners', {
            ...data,
            isActive: true,
            createdAt: new Date().toISOString(),
          }));
      toast.success('Banner disimpan.');
      navigate(LIST);
    } catch (e) {
      toast.error((e as Error).message || 'Banner gagal disimpan.', {
        description: 'Mengunggah foto memerlukan internet.',
      });
      setBusy(null);
    }
  };
  const download = async () => {
    setBusy('unduh');
    try {
      const { default: drawBanner } = await import('./editor/export-image');
      const name = `${
        design.name
          .trim()
          .replace(/[^\w-]+/g, '-')
          .toLowerCase() || 'banner'
      }.png`;
      await shareOrSaveFile({
        fileName: name,
        dataUrl: await drawBanner(design),
        title: design.name || 'Banner',
      });
    } catch (e) {
      toast.error((e as Error).message || 'Gambar banner belum bisa dibuat.');
    } finally {
      setBusy(null);
    }
  };
  useShortcuts(editor, () => void save());

  const inspecting = !wide && editor.inspecting && layers.length > 0;
  const title =
    layers.length === 1 ? layerName(layers[0]) : `${layers.length} lapisan`;
  const content = {
    templat: <TemplatePanel editor={editor} />,
    teks: <TextAddPanel editor={editor} />,
    elemen: <ElementPanel editor={editor} />,
    foto: <PhotoPanel editor={editor} />,
    latar: <BackgroundPanel editor={editor} />,
    lapisan: <LayersPanel editor={editor} />,
    atur: (
      <SetupPanel
        editor={editor}
        outlets={outlets}
        scope={scope}
        publish={publish}
        setPublish={(fields) => {
          setPublish((current) => ({ ...current, ...fields }));
          setChangedPublish(true);
        }}
      />
    ),
  }[panel];
  const tool = 'size-11 shrink-0';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background pb-[var(--sab)] pl-[var(--sal)] pr-[var(--sar)] pt-[var(--sat)]">
      <header className="flex h-16 shrink-0 items-center gap-1 border-b bg-card px-2 sm:gap-1.5 sm:px-3">
        <Button
          variant="ghost"
          size="icon"
          className={tool}
          aria-label="Kembali"
          onClick={leave}
        >
          <ArrowLeft />
        </Button>
        <h1 className="mr-auto min-w-0 truncate px-1 font-semibold max-sm:sr-only">
          {design.name || (row ? 'Ubah banner' : 'Banner baru')}
        </h1>
        <span className="mr-auto sm:hidden" />
        <Button
          variant="ghost"
          size="icon"
          className={tool}
          aria-label="Urungkan"
          disabled={!editor.canUndo}
          onClick={editor.undo}
        >
          <Undo2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={tool}
          aria-label="Ulangi"
          disabled={!editor.canRedo}
          onClick={editor.redo}
        >
          <Redo2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={tool}
          aria-label="Unduh gambar"
          disabled={!!busy}
          onClick={() => void download()}
        >
          {busy === 'unduh' ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Download />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={tool}
          aria-label="Pratinjau"
          onClick={() => setPreview(true)}
        >
          <Eye />
        </Button>
        <Button
          className="ml-1 h-11 px-4"
          disabled={!!busy}
          onClick={() => void save()}
        >
          {busy === 'simpan' && <Loader2 className="animate-spin" />}Simpan
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main
          className="relative flex min-h-0 min-w-0 shrink-0 basis-[34%] flex-col bg-muted/70 lg:order-3 lg:flex-1"
          aria-label="Kanvas banner"
        >
          <div
            className="min-h-0 flex-1 overflow-auto overscroll-contain"
            onPointerDown={(event) => {
              if (
                event.target === event.currentTarget ||
                (event.target as HTMLElement).dataset.empty
              )
                editor.select([]);
            }}
          >
            <div
              data-empty="1"
              className="grid size-max min-h-full min-w-full place-items-center p-6 sm:p-10 lg:p-12"
            >
              {space.width > 0 && (
                <Stage editor={editor} width={width} grid={grid} />
              )}
            </div>
          </div>
          {/* Ukuran ruang dibaca dari kotak ini karena kotak gulir membesar mengikuti kanvas. */}
          <div
            ref={box}
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 sm:inset-10 lg:inset-x-12 lg:bottom-20 lg:top-12"
          />
          <div
            role="group"
            aria-label="Tampilan kanvas"
            className="absolute bottom-2 right-2 flex items-center rounded-xl border bg-card/95 p-1 shadow-sm backdrop-blur sm:bottom-3 sm:right-3 [&_svg]:size-4"
          >
            <Button
              variant="ghost"
              size="icon"
              className={cn('size-9', grid && 'bg-primary/10 text-primary')}
              aria-label="Garis bantu"
              aria-pressed={grid}
              onClick={() => setGrid(!grid)}
            >
              <Grid3x3 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Perkecil kanvas"
              disabled={zoom <= ZOOMS[0]}
              onClick={() => step(-1)}
            >
              <ZoomOut />
            </Button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Perbesar kanvas"
              disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
              onClick={() => step(1)}
            >
              <ZoomIn />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Pas layar"
              disabled={zoom === 1}
              onClick={() => setZoom(1)}
            >
              <Maximize />
            </Button>
          </div>
        </main>

        <section
          aria-label={inspecting ? 'Pengaturan lapisan' : 'Panel editor'}
          className="flex min-h-0 flex-1 flex-col border-t bg-card lg:order-2 lg:w-[21rem] lg:flex-none lg:border-r lg:border-t-0"
        >
          {inspecting && (
            <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-1.5">
              <SlidersHorizontal
                aria-hidden="true"
                className="size-4 text-primary"
              />
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                {title}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                className="size-10"
                aria-label="Tutup pengaturan lapisan"
                onClick={() => editor.setInspecting(false)}
              >
                <X />
              </Button>
            </div>
          )}
          <div
            key={inspecting ? layers.map((layer) => layer.id).join() : panel}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
          >
            {inspecting ? <Inspector editor={editor} /> : content}
          </div>
        </section>

        <nav
          aria-label="Alat banner"
          className="shrink-0 border-t bg-card lg:order-1 lg:w-[5.25rem] lg:border-r lg:border-t-0"
        >
          <div
            role="tablist"
            aria-label="Alat banner"
            className="grid grid-cols-7 lg:grid-cols-1 lg:gap-1 lg:p-1.5"
          >
            {PANELS.map(({ id, label, icon: Icon }) => {
              const on = panel === id && !inspecting;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  className={cn(
                    'flex h-[3.75rem] min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors lg:h-16 lg:rounded-xl lg:text-xs',
                    on
                      ? 'text-primary lg:bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  onClick={() => editor.openPanel(id)}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  <span className="max-w-full truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {wide && layers.length > 0 && (
          <aside
            aria-label="Pengaturan lapisan"
            className="order-4 flex w-80 shrink-0 flex-col border-l bg-card"
          >
            <h2 className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-sm font-semibold">
              <SlidersHorizontal
                aria-hidden="true"
                className="size-4 text-primary"
              />
              <span className="truncate">{title}</span>
            </h2>
            <div
              key={layers.map((layer) => layer.id).join()}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
            >
              <Inspector editor={editor} />
            </div>
          </aside>
        )}
      </div>
      {preview && (
        <PreviewDialog design={design} onClose={() => setPreview(false)} />
      )}
      {leaving && (
        <ConfirmDialog
          title="Keluar tanpa menyimpan?"
          note="Perubahan pada banner ini akan hilang."
          action="Keluar"
          onConfirm={async () => navigate(LIST)}
          onClose={() => setLeaving(false)}
        />
      )}
    </div>
  );
}
