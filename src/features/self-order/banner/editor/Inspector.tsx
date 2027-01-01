import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Bold,
  CaseUpper,
  ChevronsDown,
  ChevronsUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Crop,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  ImagePlus,
  Italic,
  Lock,
  LockOpen,
  Trash2,
  Underline,
  Ungroup,
} from 'lucide-react';
import { toast } from 'sonner';
import { FONTS, fontFamily, fontOf } from '@/banner/fonts';
import { ICONS } from '@/banner/icons';
import type {
  ButtonLayer,
  IconLayer,
  ImageLayer,
  Layer,
  Motion,
  ShapeLayer,
  Target,
  TextEffect,
  TextLayer,
} from '@/banner/model';
import { MASKS, SHAPES, shapeOf } from '@/banner/shapes';
import { cleanHtml } from '@/banner/text';
import PhotoCropModal from '@/components/photo/PhotoCropModal';
import { Button } from '@/components/ui/button';
import { Field, SwitchRow } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { ChoiceTiles, Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { useDbQuery, type Category, type Product } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import ImageEraser from '../eraser/ImageEraser';
import { smallPhoto } from './AddPanels';
import {
  ColorField,
  FilterField,
  IconRow,
  PaintField,
  Range,
  Section,
  ShadowField,
  StrokeField,
} from './controls';
import {
  align,
  distribute,
  reorder,
  setGroup,
  type Edge,
  type Order,
} from './ops';
import type { Editor } from './use-editor';

interface Props<T extends Layer = Layer> {
  editor: Editor;
  layer: T;
}

const MOTIONS: { value: Motion; label: string }[] = [
  { value: 'tanpa', label: 'Diam' },
  { value: 'pudar', label: 'Muncul' },
  { value: 'naik', label: 'Naik' },
  { value: 'turun', label: 'Turun' },
  { value: 'geser', label: 'Geser' },
  { value: 'membesar', label: 'Membesar' },
  { value: 'berdenyut', label: 'Berdenyut' },
];
const EFFECTS: { value: TextEffect; label: string }[] = [
  { value: 'tanpa', label: 'Tanpa' },
  { value: 'angkat', label: 'Bayangan' },
  { value: 'garis', label: 'Garis tepi' },
  { value: 'kosong', label: 'Berongga' },
  { value: 'neon', label: 'Neon' },
  { value: 'tumpuk', label: 'Bertumpuk' },
  { value: 'sorot', label: 'Sorotan' },
];
const WEIGHTS = [
  ['300', 'Tipis'],
  ['400', 'Biasa'],
  ['500', 'Sedang'],
  ['600', 'Agak tebal'],
  ['700', 'Tebal'],
  ['800', 'Sangat tebal'],
  ['900', 'Hitam'],
].map(([value, label]) => ({ value, label }));

/** Ketebalan yang benar-benar dimiliki sebuah font. */
function weightsOf(id: string) {
  const files = fontOf(id).files;
  const fits = (value: number) =>
    files.some(({ weight }) => {
      const [low, high = low] = weight.split(' ').map(Number);
      return value >= low && value <= high;
    });
  return WEIGHTS.filter((item) => fits(Number(item.value)));
}

function FontFields({
  font,
  weight,
  onChange,
}: {
  font: string;
  weight: number;
  onChange: (fields: { font?: string; weight?: number }) => void;
}) {
  const weights = weightsOf(font);
  const near = (id: string) =>
    weightsOf(id).reduce(
      (best, item) =>
        Math.abs(Number(item.value) - weight) < Math.abs(best - weight)
          ? Number(item.value)
          : best,
      Number(weightsOf(id)[0].value),
    );
  return (
    <div
      className={cn('grid gap-2', weights.length > 1 && 'grid-cols-[3fr_2fr]')}
    >
      <SelectBox
        label="Jenis huruf"
        value={font}
        options={FONTS.map((item) => ({
          value: item.id,
          label: item.label,
          hint: item.group,
          icon: (
            <span
              aria-hidden="true"
              className="w-8 text-center text-lg leading-none"
              style={{ fontFamily: fontFamily(item.id) }}
            >
              Ag
            </span>
          ),
        }))}
        onChange={(id) => onChange({ font: id, weight: near(id) })}
      />
      {weights.length > 1 && (
        <SelectBox
          label="Ketebalan huruf"
          value={String(near(font))}
          options={weights}
          onChange={(value) => onChange({ weight: Number(value) })}
        />
      )}
    </div>
  );
}

// ── Teks ─────────────────────────────────────────────────────
function TextFields({ editor, layer }: Props<TextLayer>) {
  const box = useRef<HTMLDivElement>(null);
  const edit = (fields: Partial<TextLayer>, tag?: string) =>
    editor.edit('teks', fields, tag);
  useEffect(() => {
    if (box.current && document.activeElement !== box.current)
      box.current.innerHTML = cleanHtml(layer.html);
  }, [layer.html, layer.id]);
  /** Saat ada tulisan yang disorot, hanya bagian itu yang berubah. Selain itu, seluruh lapisan. */
  const format = (
    command: 'bold' | 'italic' | 'underline',
    whole: () => void,
  ) => {
    const selection = window.getSelection();
    const host =
      selection?.anchorNode instanceof Element
        ? selection.anchorNode
        : selection?.anchorNode?.parentElement;
    const field = host?.closest<HTMLElement>('[contenteditable="true"]');
    if (!field || !selection || selection.isCollapsed) return whole();
    document.execCommand(command);
    edit({ html: field.innerHTML }, 'ketik');
  };
  return (
    <>
      <Section title="Tulisan">
        <div
          ref={box}
          role="textbox"
          aria-multiline="true"
          aria-label="Isi tulisan"
          contentEditable
          suppressContentEditableWarning
          className="min-h-12 max-h-32 overflow-y-auto rounded-xl border border-input bg-card px-3.5 py-3 text-base leading-snug outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/20"
          onInput={(event) =>
            edit({ html: event.currentTarget.innerHTML }, 'ketik')
          }
          onPaste={(event) => {
            event.preventDefault();
            document.execCommand(
              'insertText',
              false,
              event.clipboardData.getData('text/plain'),
            );
          }}
        />
        <FontFields font={layer.font} weight={layer.weight} onChange={edit} />
        <div className="grid grid-cols-[4fr_3fr] gap-2">
          <IconRow
            label="Gaya huruf"
            items={[
              {
                label: 'Tebal',
                icon: <Bold />,
                active: layer.weight >= 700,
                keepFocus: true,
                onClick: () =>
                  format('bold', () =>
                    edit({ weight: layer.weight >= 700 ? 400 : 700 }),
                  ),
              },
              {
                label: 'Miring',
                icon: <Italic />,
                active: layer.italic,
                keepFocus: true,
                onClick: () =>
                  format('italic', () => edit({ italic: !layer.italic })),
              },
              {
                label: 'Garis bawah',
                icon: <Underline />,
                active: layer.underline,
                keepFocus: true,
                onClick: () =>
                  format('underline', () =>
                    edit({ underline: !layer.underline }),
                  ),
              },
              {
                label: 'Huruf besar',
                icon: <CaseUpper />,
                active: layer.upper,
                onClick: () => edit({ upper: !layer.upper }),
              },
            ]}
          />
          <IconRow
            label="Rata tulisan"
            items={(
              [
                ['left', 'Rata kiri', <AlignLeft />],
                ['center', 'Rata tengah', <AlignCenter />],
                ['right', 'Rata kanan', <AlignRight />],
              ] as const
            ).map(([value, label, icon]) => ({
              label,
              icon,
              active: layer.align === value,
              onClick: () => edit({ align: value }),
            }))}
          />
        </div>
        <Range
          label="Ukuran huruf"
          value={layer.size}
          min={1}
          max={30}
          step={0.1}
          onChange={(size) => edit({ size }, 'huruf')}
        />
        <div className="grid grid-cols-2 gap-4">
          <Range
            label="Jarak huruf"
            value={layer.spacing}
            min={-10}
            max={50}
            reset={0}
            onChange={(spacing) => edit({ spacing }, 'jarak-huruf')}
          />
          <Range
            label="Jarak baris"
            value={layer.leading}
            min={0.8}
            max={2.5}
            step={0.05}
            reset={1.2}
            onChange={(leading) => edit({ leading }, 'jarak-baris')}
          />
        </div>
      </Section>
      <Section title="Warna tulisan">
        <PaintField
          label="Warna tulisan"
          value={layer.fill}
          onChange={(fill, tag) => edit({ fill }, tag)}
        />
      </Section>
      <Section title="Efek">
        <ChoiceTiles
          label="Efek tulisan"
          columns={4}
          value={layer.effect}
          options={EFFECTS}
          onChange={(effect) => edit({ effect })}
        />
        {layer.effect !== 'tanpa' && (
          <Range
            label="Kekuatan"
            value={layer.effectSize}
            max={100}
            unit="%"
            onChange={(effectSize) => edit({ effectSize }, 'efek')}
          />
        )}
        {layer.effect !== 'tanpa' && layer.effect !== 'kosong' && (
          <ColorField
            label="Warna efek"
            alpha
            value={layer.effectColor}
            onChange={(effectColor) => edit({ effectColor }, 'warna-efek')}
          />
        )}
      </Section>
    </>
  );
}

// ── Foto ─────────────────────────────────────────────────────
function PhotoFields({ editor, layer }: Props<ImageLayer>) {
  const [erasing, setErasing] = useState(false);
  const [crop, setCrop] = useState<File | null>(null);
  const edit = (fields: Partial<ImageLayer>, tag?: string) =>
    editor.edit('gambar', fields, tag);
  const replace = (file: File) =>
    void smallPhoto(file).then(
      ({ url, ratio }) =>
        edit({ url, h: layer.w * ratio, zoom: 100, focusX: 50, focusY: 50 }),
      (error) => toast.error((error as Error).message),
    );
  const startCrop = async () => {
    try {
      setCrop(
        new File([await (await fetch(layer.url)).blob()], 'foto.png', {
          type: 'image/png',
        }),
      );
    } catch {
      toast.error('Foto belum bisa dibuka. Periksa internet lalu coba lagi.');
    }
  };
  return (
    <>
      <Section title="Foto">
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-auto flex-col gap-1.5 whitespace-normal px-1 py-2.5 text-xs"
            onClick={() => void startCrop()}
          >
            <Crop />
            Potong
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-auto flex-col gap-1.5 whitespace-normal px-1 py-2.5 text-xs"
            onClick={() => setErasing(true)}
          >
            <Eraser />
            Hapus latar
          </Button>
          <FileButton
            label="Ganti"
            icon={<ImagePlus />}
            accept="image/*"
            className="h-auto flex-col gap-1.5 whitespace-normal px-1 py-2.5 text-xs"
            onPick={replace}
          />
        </div>
        <IconRow
          label="Balik foto"
          items={[
            {
              label: 'Balik ke samping',
              icon: <FlipHorizontal2 />,
              active: layer.flipX,
              onClick: () => edit({ flipX: !layer.flipX }),
            },
            {
              label: 'Balik ke atas bawah',
              icon: <FlipVertical2 />,
              active: layer.flipY,
              onClick: () => edit({ flipY: !layer.flipY }),
            },
          ]}
        />
      </Section>
      <Section title="Bentuk foto">
        <div
          role="radiogroup"
          aria-label="Bentuk foto"
          className="grid grid-cols-5 gap-2"
        >
          {MASKS.map((mask) => (
            <button
              key={mask.value}
              type="button"
              role="radio"
              aria-checked={layer.mask === mask.value}
              aria-label={mask.label}
              title={mask.label}
              className={cn(
                'aspect-square rounded-xl border p-2',
                layer.mask === mask.value
                  ? 'border-primary ring-1 ring-primary'
                  : 'hover:bg-accent',
              )}
              onClick={() => edit({ mask: mask.value })}
            >
              <img
                src={layer.url}
                alt=""
                className="size-full object-cover"
                style={{ clipPath: mask.clip }}
              />
            </button>
          ))}
        </div>
        {layer.mask === 'kotak' && (
          <Range
            label="Sudut membulat"
            value={layer.radius}
            max={20}
            step={0.1}
            reset={0}
            onChange={(radius) => edit({ radius }, 'sudut')}
          />
        )}
        <SwitchRow
          label="Foto utuh"
          note="Seluruh foto terlihat walau bingkainya tidak penuh."
          checked={layer.fit === 'contain'}
          onChange={(on) => edit({ fit: on ? 'contain' : 'cover' })}
        />
        {layer.fit === 'cover' && (
          <>
            <Range
              label="Perbesar isi"
              value={layer.zoom}
              min={100}
              max={300}
              unit="%"
              reset={100}
              onChange={(zoom) => edit({ zoom }, 'zoom')}
            />
            <div className="grid grid-cols-2 gap-4">
              <Range
                label="Geser isi"
                value={layer.focusX}
                max={100}
                reset={50}
                onChange={(focusX) => edit({ focusX }, 'isi-x')}
              />
              <Range
                label="Naik turun"
                value={layer.focusY}
                max={100}
                reset={50}
                onChange={(focusY) => edit({ focusY }, 'isi-y')}
              />
            </div>
          </>
        )}
      </Section>
      <Section title="Warna foto">
        <FilterField
          value={layer.filter}
          url={layer.url}
          onChange={(filter, tag) => edit({ filter }, tag)}
        />
      </Section>
      <Section title="Bingkai">
        <StrokeField
          value={layer.stroke}
          onChange={(stroke, tag) => edit({ stroke }, tag)}
        />
      </Section>
      <ShadowField
        value={layer.shadow}
        onChange={(shadow, tag) => edit({ shadow }, tag)}
      />
      {erasing && (
        <ImageEraser
          url={layer.url}
          onClose={() => setErasing(false)}
          onSave={(url) => {
            edit({ url, fit: 'contain' });
            setErasing(false);
          }}
        />
      )}
      <PhotoCropModal
        open={!!crop}
        file={crop}
        aspectRatio={layer.w / layer.h}
        disableCompression
        onOpenChange={(on) => {
          if (!on) setCrop(null);
        }}
        onCropped={(url) => {
          edit({ url, zoom: 100, focusX: 50, focusY: 50 });
          setCrop(null);
        }}
      />
    </>
  );
}

// ── Bentuk dan ikon ──────────────────────────────────────────
function ShapeFields({ editor, layer }: Props<ShapeLayer>) {
  const edit = (fields: Partial<ShapeLayer>, tag?: string) =>
    editor.edit('bentuk', fields, tag);
  const line = shapeOf(layer.shape).line;
  return (
    <>
      <Section title="Bentuk">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <SelectBox
            label="Ganti bentuk"
            value={layer.shape}
            options={SHAPES.filter((shape) => !!shape.line === !!line).map(
              (shape) => ({ value: shape.id, label: shape.label }),
            )}
            onChange={(shape) => edit({ shape })}
          />
          <IconRow
            label="Balik bentuk"
            items={[
              {
                label: 'Balik ke samping',
                icon: <FlipHorizontal2 />,
                active: layer.flipX,
                onClick: () => edit({ flipX: !layer.flipX }),
              },
              {
                label: 'Balik ke atas bawah',
                icon: <FlipVertical2 />,
                active: layer.flipY,
                onClick: () => edit({ flipY: !layer.flipY }),
              },
            ]}
          />
        </div>
        {layer.shape === 'kotak' && (
          <Range
            label="Sudut membulat"
            value={layer.radius}
            max={20}
            step={0.1}
            reset={0}
            onChange={(radius) => edit({ radius }, 'sudut')}
          />
        )}
      </Section>
      <Section title="Warna">
        <PaintField
          label="Warna bentuk"
          alpha
          value={layer.fill}
          onChange={(fill, tag) => edit({ fill }, tag)}
        />
      </Section>
      <Section title="Garis">
        {line ? (
          <>
            <Range
              label="Tebal garis"
              value={layer.stroke.width}
              min={0.1}
              max={4}
              step={0.1}
              onChange={(width) =>
                edit({ stroke: { ...layer.stroke, width } }, 'garis')
              }
            />
            <SwitchRow
              label="Garis putus-putus"
              checked={layer.stroke.dash}
              onChange={(dash) => edit({ stroke: { ...layer.stroke, dash } })}
            />
          </>
        ) : (
          <StrokeField
            dash
            value={layer.stroke}
            onChange={(stroke, tag) => edit({ stroke }, tag)}
          />
        )}
      </Section>
      <ShadowField
        value={layer.shadow}
        onChange={(shadow, tag) => edit({ shadow }, tag)}
      />
    </>
  );
}

function IconFields({ editor, layer }: Props<IconLayer>) {
  const edit = (fields: Partial<IconLayer>, tag?: string) =>
    editor.edit('ikon', fields, tag);
  return (
    <>
      <Section title="Ikon">
        <SelectBox
          label="Ganti ikon"
          value={layer.icon}
          options={ICONS.map(({ id, label, group, icon: Icon }) => ({
            value: id,
            label,
            hint: group,
            icon: <Icon className="size-5" />,
          }))}
          onChange={(icon) => edit({ icon })}
        />
        <ColorField
          label="Warna ikon"
          alpha
          value={layer.color}
          onChange={(color) => edit({ color }, 'warna')}
        />
        <Range
          label="Tebal garis"
          value={layer.thickness}
          min={0.5}
          max={4}
          step={0.1}
          reset={2}
          onChange={(thickness) => edit({ thickness }, 'garis')}
        />
        <SwitchRow
          label="Isi penuh"
          checked={layer.filled}
          onChange={(filled) => edit({ filled })}
        />
      </Section>
      <ShadowField
        value={layer.shadow}
        onChange={(shadow, tag) => edit({ shadow }, tag)}
      />
    </>
  );
}

// ── Tombol ───────────────────────────────────────────────────
function TargetField({
  value,
  onChange,
}: {
  value: Target;
  onChange: (target: Target, tag?: string) => void;
}) {
  const products = useDbQuery<Product>('products');
  const categories = useDbQuery<Category>('categories');
  const pick = (to: Target['to']) => {
    if (to === 'menu') onChange({ to });
    else if (to === 'web') onChange({ to, url: '' });
    else {
      const first = (to === 'produk' ? products : categories)[0];
      if (first) onChange({ to, id: String(first.id) });
      else
        toast.error(
          to === 'produk' ? 'Belum ada produk.' : 'Belum ada kategori.',
        );
    }
  };
  return (
    <div className="space-y-3">
      <ChoiceTiles
        label="Saat tombol ditekan"
        value={value.to}
        options={[
          { value: 'menu', label: 'Buka menu' },
          { value: 'produk', label: 'Buka produk' },
          { value: 'kategori', label: 'Buka kategori' },
          { value: 'web', label: 'Buka tautan' },
        ]}
        onChange={pick}
      />
      {value.to === 'produk' && (
        <SelectBox
          label="Produk tujuan"
          value={value.id}
          options={optionsOf(
            [...products].sort((a, b) => a.name.localeCompare(b.name)),
          )}
          onChange={(id) => onChange({ to: 'produk', id })}
        />
      )}
      {value.to === 'kategori' && (
        <SelectBox
          label="Kategori tujuan"
          value={value.id}
          options={optionsOf(categories)}
          onChange={(id) => onChange({ to: 'kategori', id })}
        />
      )}
      {value.to === 'web' && (
        <Field label="Tautan tombol" htmlFor="tombol-tautan">
          <Input
            id="tombol-tautan"
            inputMode="url"
            autoCapitalize="none"
            placeholder="https://contoh.id"
            className="h-12"
            value={value.url}
            onChange={(event) =>
              onChange({ to: 'web', url: event.target.value }, 'tautan')
            }
          />
        </Field>
      )}
    </div>
  );
}

function ButtonFields({ editor, layer }: Props<ButtonLayer>) {
  const edit = (fields: Partial<ButtonLayer>, tag?: string) =>
    editor.edit('tombol', fields, tag);
  return (
    <>
      <Section title="Tombol">
        <Field label="Tulisan tombol" htmlFor="tombol-tulisan">
          <Input
            id="tombol-tulisan"
            maxLength={60}
            className="h-12"
            value={layer.text}
            onChange={(event) => edit({ text: event.target.value }, 'ketik')}
          />
        </Field>
        <FontFields font={layer.font} weight={layer.weight} onChange={edit} />
        <SelectBox
          label="Ikon tombol"
          value={layer.icon}
          options={[
            { value: '', label: 'Tanpa ikon' },
            ...ICONS.map(({ id, label, icon: Icon }) => ({
              value: id,
              label,
              icon: <Icon className="size-5" />,
            })),
          ]}
          onChange={(icon) => edit({ icon })}
        />
        <Range
          label="Ukuran huruf"
          value={layer.size}
          min={1}
          max={10}
          step={0.1}
          onChange={(size) => edit({ size }, 'huruf')}
        />
        <div className="grid grid-cols-2 gap-4">
          <Range
            label="Tinggi"
            value={layer.padY}
            max={6}
            step={0.1}
            onChange={(padY) => edit({ padY }, 'tinggi')}
          />
          <Range
            label="Sudut membulat"
            value={layer.radius}
            max={8}
            step={0.1}
            onChange={(radius) => edit({ radius }, 'sudut')}
          />
        </div>
      </Section>
      <Section title="Saat ditekan">
        <TargetField
          value={layer.target}
          onChange={(target, tag) => edit({ target }, tag)}
        />
      </Section>
      <Section title="Warna tulisan">
        <ColorField
          label="Warna tulisan tombol"
          value={layer.color}
          onChange={(color) => edit({ color }, 'warna-tulisan')}
        />
      </Section>
      <Section title="Warna tombol">
        <PaintField
          label="Warna tombol"
          alpha
          value={layer.fill}
          onChange={(fill, tag) => edit({ fill }, tag)}
        />
      </Section>
      <Section title="Garis tepi">
        <StrokeField
          max={1.5}
          value={layer.stroke}
          onChange={(stroke, tag) => edit({ stroke }, tag)}
        />
      </Section>
      <ShadowField
        value={layer.shadow}
        onChange={(shadow, tag) => edit({ shadow }, tag)}
      />
    </>
  );
}

// ── Susunan, berlaku untuk semua ─────────────────────────────
const EDGES: [Edge, string, React.ReactNode][] = [
  ['kiri', 'Rata kiri kanvas', <AlignStartVertical />],
  ['tengah', 'Tengah kanvas', <AlignCenterVertical />],
  ['kanan', 'Rata kanan kanvas', <AlignEndVertical />],
  ['atas', 'Rata atas kanvas', <AlignStartHorizontal />],
  ['sedang', 'Tengah tegak', <AlignCenterHorizontal />],
  ['bawah', 'Rata bawah kanvas', <AlignEndHorizontal />],
];
const ORDERS: [Order, string, React.ReactNode][] = [
  ['belakang', 'Paling belakang', <ChevronsDown />],
  ['turun', 'Mundur', <ChevronDown />],
  ['naik', 'Maju', <ChevronUp />],
  ['depan', 'Paling depan', <ChevronsUp />],
];

export default function Inspector({ editor }: { editor: Editor }) {
  const { layers, ids, set, heights } = editor;
  if (!layers.length) return null;
  const single = layers.length === 1 ? layers[0] : null;
  const first = layers[0];
  const grouped = layers.every(
    (layer) => layer.group && layer.group === first.group,
  );
  const locked = layers.every((layer) => layer.locked);
  return (
    <div className="space-y-5">
      <IconRow
        label="Tindakan lapisan"
        items={[
          { label: 'Gandakan', icon: <Copy />, onClick: editor.duplicate },
          {
            label: locked ? 'Buka kunci' : 'Kunci',
            icon: locked ? <Lock /> : <LockOpen />,
            active: locked,
            onClick: () => editor.editAll({ locked: !locked }),
          },
          ...(layers.length > 1
            ? [
                {
                  label: grouped ? 'Pisahkan kelompok' : 'Jadikan kelompok',
                  icon: grouped ? <Ungroup /> : <Group />,
                  active: grouped,
                  onClick: () =>
                    set((design) => setGroup(design, ids, !grouped)),
                },
              ]
            : []),
          {
            label: 'Hapus lapisan',
            icon: <Trash2 className="text-destructive" />,
            disabled: locked,
            onClick: editor.remove,
          },
        ]}
      />
      {!single && (
        <p className="text-sm text-muted-foreground">
          {layers.length} lapisan terpilih
          {grouped ? ' sebagai satu kelompok' : ''}.
        </p>
      )}
      {single?.kind === 'teks' && (
        <TextFields key={single.id} editor={editor} layer={single} />
      )}
      {single?.kind === 'gambar' && (
        <PhotoFields key={single.id} editor={editor} layer={single} />
      )}
      {single?.kind === 'bentuk' && (
        <ShapeFields key={single.id} editor={editor} layer={single} />
      )}
      {single?.kind === 'ikon' && (
        <IconFields key={single.id} editor={editor} layer={single} />
      )}
      {single?.kind === 'tombol' && (
        <ButtonFields key={single.id} editor={editor} layer={single} />
      )}
      <Section title="Susunan">
        <IconRow
          label={single || grouped ? 'Rata ke kanvas' : 'Ratakan lapisan'}
          items={EDGES.map(([edge, label, icon]) => ({
            label,
            icon,
            disabled: locked,
            onClick: () =>
              set((design) => align(design, ids, edge, heights.current)),
          }))}
        />
        {layers.length > 2 && !grouped && (
          <IconRow
            label="Samakan jarak"
            items={[
              {
                label: 'Samakan jarak ke samping',
                icon: <AlignHorizontalDistributeCenter />,
                onClick: () =>
                  set((design) =>
                    distribute(design, ids, 'x', heights.current),
                  ),
              },
              {
                label: 'Samakan jarak ke bawah',
                icon: <AlignVerticalDistributeCenter />,
                onClick: () =>
                  set((design) =>
                    distribute(design, ids, 'y', heights.current),
                  ),
              },
            ]}
          />
        )}
        <IconRow
          label="Urutan lapisan"
          items={ORDERS.map(([order, label, icon]) => ({
            label,
            icon,
            onClick: () => set((design) => reorder(design, ids, order)),
          }))}
        />
        {single && (
          <Range
            label="Putar"
            value={single.rotate}
            min={-180}
            max={180}
            unit="°"
            reset={0}
            onChange={(rotate) => editor.editAll({ rotate }, 'putar')}
          />
        )}
        <Range
          label="Kejelasan"
          value={first.opacity}
          max={100}
          unit="%"
          reset={100}
          onChange={(opacity) => editor.editAll({ opacity }, 'jelas')}
        />
      </Section>
      <Section title="Gerak saat tampil">
        <Segmented
          label="Gerak saat tampil"
          value={first.motion}
          options={MOTIONS}
          onChange={(motion) => editor.editAll({ motion })}
        />
      </Section>
      {single && (
        <Field label="Nama lapisan" htmlFor="lapisan-nama">
          <Input
            id="lapisan-nama"
            className="h-12"
            maxLength={60}
            placeholder="Mengikuti isinya"
            value={single.name}
            onChange={(event) =>
              editor.editAll({ name: event.target.value }, 'nama')
            }
          />
        </Field>
      )}
    </div>
  );
}
