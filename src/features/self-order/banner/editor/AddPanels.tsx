import { useMemo, useState } from 'react';
import {
  Camera,
  ImagePlus,
  LayoutTemplate,
  MousePointerClick,
  QrCode,
} from 'lucide-react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import BannerView from '@/banner/BannerView';
import { FONTS, fontFamily } from '@/banner/fonts';
import { ICONS } from '@/banner/icons';
import {
  NO_STROKE,
  SOFT_SHADOW,
  linear,
  solid,
  type Layer,
} from '@/banner/model';
import { SHAPES } from '@/banner/shapes';
import { safeLink } from '@/banner/text';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/surface';
import { useDbQuery, type Product, type Voucher } from '@/hooks/db-hooks';
import { cldThumb } from '@/lib/cld';
import { rp } from '@/lib/money';
import { Section } from './controls';
import { make, newId, setRatio } from './ops';
import { TEMPLATES } from './templates';
import type { Editor } from './use-editor';

interface Props {
  editor: Editor;
}
const grouped = <T extends { group: string }>(list: T[]): [string, T[]][] =>
  [...new Set(list.map((item) => item.group))].map((group) => [
    group,
    list.filter((item) => item.group === group),
  ]);

// ── Templat ──────────────────────────────────────────────────
export function TemplatePanel({ editor }: Props) {
  const groups = useMemo(() => grouped(TEMPLATES), []);
  const [group, setGroup] = useState('');
  const use = (build: (typeof TEMPLATES)[number]['build']) => {
    const { background, layers, ratio } = setRatio(
      build(),
      editor.design.ratio,
    );
    editor.set((design) => ({ ...design, background, layers, ratio }));
    editor.select([], false);
    toast.success('Templat dipasang. Tekan Urungkan untuk kembali.');
  };
  return (
    <div className="space-y-5">
      <Segmented
        label="Kelompok templat"
        value={group}
        options={[
          { value: '', label: 'Semua' },
          ...groups.map(([name]) => ({ value: name, label: name })),
        ]}
        onChange={setGroup}
      />
      {groups
        .filter(([name]) => !group || name === group)
        .map(([name, list]) => (
          <section key={name} aria-label={name}>
            <h3 className="mb-2 text-sm font-semibold">{name}</h3>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1 2xl:grid-cols-2">
              {list.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="group min-w-0 text-left"
                  onClick={() => use(template.build)}
                >
                  <Sample id={template.id} />
                  <span className="mt-1.5 block truncate text-[13px] text-muted-foreground group-hover:text-foreground">
                    {template.label}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
function Sample({ id }: { id: string }) {
  const design = useMemo(
    () => TEMPLATES.find((template) => template.id === id)!.build(),
    [id],
  );
  return (
    <BannerView
      design={design}
      className="pointer-events-none rounded-lg ring-1 ring-border transition-shadow group-hover:ring-2 group-hover:ring-primary"
    />
  );
}

// ── Teks dan tombol ──────────────────────────────────────────
const PRESETS: { label: string; look: () => Layer }[] = [
  {
    label: 'Judul besar',
    look: () =>
      make('teks', {
        html: 'Judul besar',
        w: 60,
        size: 7,
        weight: 800,
        leading: 1.1,
        align: 'center',
      }),
  },
  {
    label: 'Subjudul',
    look: () =>
      make('teks', {
        html: 'Subjudul',
        w: 50,
        size: 4,
        weight: 600,
        align: 'center',
      }),
  },
  {
    label: 'Isi tulisan',
    look: () =>
      make('teks', {
        html: 'Isi tulisan',
        w: 45,
        size: 2.6,
        weight: 500,
        leading: 1.35,
        align: 'center',
      }),
  },
];
const STYLED: { label: string; look: () => Layer }[] = [
  {
    label: 'Harga',
    look: () =>
      make('teks', {
        html: 'Rp25.000',
        w: 34,
        size: 6,
        font: 'poppins',
        weight: 700,
        align: 'center',
        effect: 'sorot',
        effectColor: '#dc2626',
        effectSize: 60,
      }),
  },
  {
    label: 'DISKON',
    look: () =>
      make('teks', {
        html: 'DISKON',
        w: 40,
        size: 9,
        font: 'anton',
        weight: 400,
        align: 'center',
        leading: 1.05,
        fill: solid('#fde047'),
        effect: 'tumpuk',
        effectColor: '#b91c1c',
        effectSize: 60,
      }),
  },
  {
    label: 'Spesial',
    look: () =>
      make('teks', {
        html: 'Spesial',
        w: 40,
        size: 8,
        font: 'pacifico',
        weight: 400,
        align: 'center',
        leading: 1.3,
      }),
  },
  {
    label: 'Gratis',
    look: () =>
      make('teks', {
        html: 'Gratis',
        w: 36,
        size: 8,
        font: 'baloo-2',
        weight: 800,
        align: 'center',
        leading: 1,
        fill: solid('#16a34a'),
        effect: 'garis',
        effectColor: '#ffffff',
        effectSize: 70,
      }),
  },
  {
    label: 'Buka 24 jam',
    look: () =>
      make('teks', {
        html: 'Buka 24 jam',
        w: 50,
        size: 6,
        font: 'righteous',
        weight: 400,
        align: 'center',
        effect: 'neon',
        effectColor: '#06b6d4',
        effectSize: 55,
      }),
  },
  {
    label: 'Elegan',
    look: () =>
      make('teks', {
        html: 'Elegan',
        w: 40,
        size: 7,
        font: 'playfair-display',
        weight: 700,
        italic: true,
        align: 'center',
        fill: linear(90, '#fde68a', '#d97706'),
      }),
  },
];
const BUTTONS: { label: string; look: () => Layer }[] = [
  { label: 'Lihat menu', look: () => make('tombol') },
  {
    label: 'Pesan sekarang',
    look: () =>
      make('tombol', {
        text: 'Pesan sekarang',
        w: 24,
        radius: 4,
        fill: solid('#1d4ed8'),
        color: '#ffffff',
        icon: 'tas',
      }),
  },
  {
    label: 'Selengkapnya',
    look: () =>
      make('tombol', {
        text: 'Selengkapnya',
        w: 21,
        fill: solid('#ffffff00'),
        color: '#ffffff',
        stroke: { ...NO_STROKE, width: 0.25 },
      }),
  },
  {
    label: 'Ambil promo',
    look: () =>
      make('tombol', {
        text: 'Ambil promo',
        w: 21,
        radius: 4,
        fill: linear(90, '#f97316', '#dc2626'),
        color: '#ffffff',
        shadow: SOFT_SHADOW,
        motion: 'berdenyut',
      }),
  },
];

/** Contoh digambar dengan komponen banner yang sama supaya tampilannya persis. */
function LookButton({
  label,
  look,
  editor,
}: {
  label: string;
  look: () => Layer;
  editor: Editor;
}) {
  const design = useMemo(() => {
    const layer = look();
    const scale = 84 / layer.w;
    const shown = {
      ...layer,
      w: 84,
      x: 50,
      y: 50,
      motion: 'tanpa' as const,
      ...('size' in layer ? { size: layer.size * scale } : {}),
      ...(layer.kind === 'tombol'
        ? {
            padX: layer.padX * scale,
            padY: layer.padY * scale,
            radius: layer.radius * scale,
            stroke: { ...layer.stroke, width: layer.stroke.width * scale },
          }
        : {}),
    } as Layer;
    return {
      name: '',
      ratio: '2:1' as const,
      layers: [shown],
      background: {
        type: 'warna' as const,
        paint: linear(135, '#1e293b', '#475569'),
        url: '',
        focusX: 50,
        focusY: 50,
        zoom: 100,
        filter: {
          brightness: 100,
          contrast: 100,
          saturate: 100,
          blur: 0,
          grayscale: 0,
          sepia: 0,
          hue: 0,
        },
        overlay: { on: false, paint: solid('#000000') },
        pattern: {
          kind: 'tanpa' as const,
          color: '#ffffff',
          opacity: 0,
          size: 3,
        },
      },
    };
  }, [look]);
  return (
    <button
      type="button"
      aria-label={`Tambah ${label}`}
      className="rounded-xl transition-transform active:scale-95"
      onClick={() => editor.add([look()])}
    >
      <BannerView design={design} className="pointer-events-none rounded-xl" />
    </button>
  );
}

export function TextAddPanel({ editor }: Props) {
  return (
    <div className="space-y-5">
      <Section title="Tambah tulisan">
        {PRESETS.map(({ label, look }, index) => (
          <button
            key={label}
            type="button"
            className="flex min-h-12 w-full items-center rounded-xl border px-4 text-left transition-colors hover:bg-accent"
            style={{
              fontSize: [21, 17, 14][index],
              fontWeight: [800, 600, 500][index],
            }}
            onClick={() => editor.add([look()])}
          >
            {label}
          </button>
        ))}
      </Section>
      <Section title="Gaya siap pakai">
        <div className="grid grid-cols-2 gap-2">
          {STYLED.map((item) => (
            <LookButton key={item.label} {...item} editor={editor} />
          ))}
        </div>
      </Section>
      <Section title="Tombol">
        <div className="grid grid-cols-2 gap-2">
          {BUTTONS.map((item) => (
            <LookButton key={item.label} {...item} editor={editor} />
          ))}
        </div>
      </Section>
      <Section title="Pilih jenis huruf">
        <div className="grid grid-cols-2 gap-2">
          {FONTS.map((font) => (
            <button
              key={font.id}
              type="button"
              className="h-12 truncate rounded-xl border px-3 text-lg hover:bg-accent"
              style={{ fontFamily: fontFamily(font.id) }}
              onClick={() =>
                editor.add([
                  make('teks', {
                    html: font.label,
                    font: font.id,
                    w: 50,
                    size: 6,
                    weight:
                      font.files[0].weight === '400' && font.files.length === 1
                        ? 400
                        : 700,
                    align: 'center',
                  }),
                ])
              }
            >
              {font.label}
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ── Elemen ───────────────────────────────────────────────────
export function ElementPanel({ editor }: Props) {
  const [tab, setTab] = useState<'bentuk' | 'ikon'>('bentuk');
  const [text, setText] = useState('');
  const word = text.trim().toLowerCase();
  const shapes = SHAPES.filter((shape) =>
    shape.label.toLowerCase().includes(word),
  );
  const icons = ICONS.filter((item) =>
    `${item.label} ${item.group}`.toLowerCase().includes(word),
  );
  return (
    <div className="space-y-4">
      <Segmented
        label="Jenis elemen"
        fill
        value={tab}
        options={[
          { value: 'bentuk', label: 'Bentuk' },
          { value: 'ikon', label: 'Ikon' },
        ]}
        onChange={setTab}
      />
      <SearchField
        label="Cari elemen"
        placeholder={
          tab === 'bentuk'
            ? 'Cari bintang, pita, Instagram'
            : 'Cari kopi, burger, hadiah'
        }
        value={text}
        onChange={setText}
      />
      {tab === 'bentuk' &&
        grouped(shapes).map(([group, list]) => (
          <section key={group} aria-label={group}>
            <h3 className="mb-2 text-sm font-semibold">{group}</h3>
            <div className="grid grid-cols-5 gap-2 lg:grid-cols-4">
              {list.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  aria-label={shape.label}
                  title={shape.label}
                  className="grid aspect-square place-items-center rounded-xl border p-3 text-foreground/75 transition-colors hover:border-primary hover:text-primary"
                  onClick={() =>
                    editor.add([
                      make('bentuk', {
                        shape: shape.id,
                        w: shape.line ? 40 : 18,
                        h: (shape.line ? 40 : 18) * (shape.tall ?? 1),
                        ...(shape.line
                          ? { stroke: { ...NO_STROKE, width: 0.5 } }
                          : {}),
                      }),
                    ])
                  }
                >
                  <svg
                    viewBox={
                      shape.box
                        ? `0 0 ${shape.box} ${shape.box}`
                        : '-4 -4 108 108'
                    }
                    preserveAspectRatio="none"
                    className="w-full overflow-visible"
                    style={{
                      height: `${Math.min(1, shape.tall ?? 1) * 100}%`,
                      maxHeight: '100%',
                    }}
                    aria-hidden="true"
                  >
                    <path
                      d={shape.path}
                      fillRule="evenodd"
                      fill={shape.line ? 'none' : 'currentColor'}
                      stroke={shape.line ? 'currentColor' : 'none'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                </button>
              ))}
            </div>
          </section>
        ))}
      {tab === 'ikon' &&
        grouped(icons).map(([group, list]) => (
          <section key={group} aria-label={group}>
            <h3 className="mb-2 text-sm font-semibold">{group}</h3>
            <div className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
              {list.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  title={label}
                  className="grid aspect-square place-items-center rounded-xl border transition-colors hover:border-primary hover:text-primary"
                  onClick={() =>
                    editor.add([make('ikon', { icon: id, w: 12 })])
                  }
                >
                  <Icon className="size-6" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          </section>
        ))}
      {!(tab === 'bentuk' ? shapes : icons).length && (
        <EmptyState
          icon={LayoutTemplate}
          title="Elemen tidak ditemukan"
          note="Coba kata lain yang lebih umum."
        />
      )}
    </div>
  );
}

// ── Foto ─────────────────────────────────────────────────────
const readFile = (file: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(new Error('Foto tidak bisa dibaca.'));
    reader.readAsDataURL(file);
  });
/** Foto asli dari ponsel bisa belasan megabyte; 1600 piksel sudah cukup tajam untuk banner. */
export async function smallPhoto(
  file: Blob,
): Promise<{ url: string; ratio: number }> {
  const image = new Image();
  image.src = await readFile(file);
  await image.decode().catch(() => {
    throw new Error('Berkas ini bukan foto yang bisa dibuka.');
  });
  const scale = Math.min(
    1,
    1600 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  // PNG dan WebP bisa transparan, jadi tidak diubah ke JPEG.
  return {
    url: canvas.toDataURL(
      /png|webp|gif|svg/.test(file.type) ? 'image/webp' : 'image/jpeg',
      0.9,
    ),
    ratio: canvas.height / canvas.width,
  };
}

export function PhotoPanel({ editor }: Props) {
  const products = useDbQuery<Product>('products');
  const vouchers = useDbQuery<Voucher>('vouchers');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const word = text.trim().toLowerCase();
  const shown = products
    .filter(
      (product) => product.photo && product.name.toLowerCase().includes(word),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const addFile = (file: File) =>
    void smallPhoto(file).then(
      ({ url, ratio }) =>
        editor.add([
          make('gambar', {
            url,
            w: ratio > 1 ? 22 : 32,
            h: (ratio > 1 ? 22 : 32) * ratio,
          }),
        ]),
      (error) => toast.error((error as Error).message),
    );
  const addProduct = (product: Product, card: boolean) => {
    const photo = make('gambar', {
      url: product.photo!,
      w: 24,
      h: 24,
      radius: 2,
      x: 70,
      y: 42,
      shadow: SOFT_SHADOW,
      name: product.name,
    });
    if (!card) return editor.add([{ ...photo, x: 50, y: 50 }]);
    const group = newId();
    const target = { to: 'produk' as const, id: String(product.id) };
    editor.add([
      { ...photo, group },
      make('teks', {
        html: product.name.replace(/[<>&]/g, ''),
        x: 70,
        y: 76,
        w: 32,
        size: 3,
        weight: 700,
        align: 'center',
        group,
      }),
      make('tombol', {
        text: `Pesan ${rp(Number(product.price) || 0)}`,
        x: 70,
        y: 89,
        w: 25,
        size: 2.2,
        radius: 3,
        group,
        target,
      }),
    ]);
  };
  const addQr = async () => {
    const url = safeLink(link);
    if (!url) {
      toast.error(
        'Isi alamat web yang benar, misalnya instagram.com/tokoanda.',
      );
      return;
    }
    editor.add([
      make('gambar', {
        url: await QRCode.toDataURL(url, { margin: 1, width: 600 }),
        w: 18,
        h: 18,
        name: 'Kode QR',
      }),
    ]);
    setLink('');
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2">
        <FileButton
          label="Galeri"
          icon={<ImagePlus />}
          accept="image/*"
          onPick={addFile}
        />
        <FileButton
          label="Kamera"
          icon={<Camera />}
          accept="image/*"
          capture="environment"
          onPick={addFile}
        />
      </div>
      <Section title="Foto produk">
        {products.some((product) => product.photo) && (
          <SearchField
            label="Cari produk berfoto"
            placeholder="Cari nama produk"
            value={text}
            onChange={setText}
          />
        )}
        {shown.length ? (
          <ul className="grid grid-cols-3 gap-2">
            {shown.slice(0, 60).map((product) => (
              <li
                key={product.id}
                className="overflow-hidden rounded-xl border"
              >
                <button
                  type="button"
                  aria-label={`Pasang foto ${product.name}`}
                  className="block w-full"
                  onClick={() => addProduct(product, false)}
                >
                  <img
                    src={cldThumb(product.photo!)}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                </button>
                <button
                  type="button"
                  aria-label={`Pasang kartu ${product.name}`}
                  title="Foto, nama, dan tombol pesan"
                  className="flex h-9 w-full items-center justify-center gap-1 border-t px-1 text-xs font-medium hover:bg-accent"
                  onClick={() => addProduct(product, true)}
                >
                  <MousePointerClick className="size-3.5 shrink-0" />
                  <span className="truncate">{product.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {word
              ? 'Tidak ada produk berfoto dengan nama itu.'
              : 'Produk yang punya foto akan muncul di sini.'}
          </p>
        )}
      </Section>
      {vouchers.some((voucher) => voucher.isActive) && (
        <Section title="Kode voucher">
          <div className="flex flex-wrap gap-2">
            {vouchers
              .filter((voucher) => voucher.isActive)
              .map((voucher) => (
                <Button
                  key={voucher.id}
                  type="button"
                  variant="outline"
                  className="h-11 font-mono"
                  onClick={() => {
                    const group = newId();
                    editor.add([
                      make('bentuk', {
                        shape: 'kupon',
                        x: 72,
                        y: 50,
                        w: 34,
                        h: 15,
                        fill: solid('#ffffff'),
                        shadow: SOFT_SHADOW,
                        group,
                      }),
                      make('teks', {
                        html: 'Pakai kode',
                        x: 72,
                        y: 42,
                        w: 28,
                        size: 1.9,
                        align: 'center',
                        weight: 500,
                        fill: solid('#475569'),
                        group,
                      }),
                      make('teks', {
                        html: voucher.code.replace(/[<>&]/g, ''),
                        x: 72,
                        y: 55,
                        w: 30,
                        size: 4,
                        align: 'center',
                        font: 'space-grotesk',
                        weight: 700,
                        fill: solid('#0f172a'),
                        group,
                      }),
                    ]);
                  }}
                >
                  {voucher.code}
                </Button>
              ))}
          </div>
        </Section>
      )}
      <Section title="Kode QR">
        <div className="flex gap-2">
          <Input
            aria-label="Alamat untuk kode QR"
            inputMode="url"
            placeholder="instagram.com/tokoanda"
            className="h-12"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-12 shrink-0"
            aria-label="Tambah kode QR"
            onClick={() => void addQr()}
          >
            <QrCode />
          </Button>
        </div>
      </Section>
    </div>
  );
}
