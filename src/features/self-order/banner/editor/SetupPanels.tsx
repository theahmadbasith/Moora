import { useState } from 'react';
import {
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Layers,
  Lock,
  LockOpen,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { RATIOS, type Background, type Pattern } from '@/banner/model';
import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import { DatePicker } from '@/components/ui/date-picker';
import { Field, SwitchRow } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { ChoiceTiles, Segmented } from '@/components/ui/segmented';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { EmptyState } from '@/components/ui/surface';
import type { Outlet } from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { cn } from '@/lib/utils';
import { smallPhoto } from './AddPanels';
import { FilterField, PaintField, Range, Section } from './controls';
import { layerName } from './layer-name';
import { editLayers, moveLayer, setRatio } from './ops';
import type { Editor } from './use-editor';

interface Props {
  editor: Editor;
}

// ── Latar ────────────────────────────────────────────────────
const PATTERNS: { value: Pattern; label: string }[] = [
  { value: 'tanpa', label: 'Tanpa' },
  { value: 'titik', label: 'Titik' },
  { value: 'garis', label: 'Garis' },
  { value: 'kotak', label: 'Kotak' },
  { value: 'silang', label: 'Silang' },
  { value: 'gelombang', label: 'Ombak' },
  { value: 'sinar', label: 'Sinar' },
];
export function BackgroundPanel({ editor }: Props) {
  const b = editor.design.background;
  const [busy, setBusy] = useState(false);
  const edit = (fields: Partial<Background>, tag?: string) =>
    editor.set(
      (design) => ({
        ...design,
        background: { ...design.background, ...fields },
      }),
      tag && `latar-${tag}`,
    );
  const choose = async (file: File) => {
    setBusy(true);
    try {
      edit({
        url: (await smallPhoto(file)).url,
        type: 'foto',
        zoom: 100,
        focusX: 50,
        focusY: 50,
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      {b.url && (
        <Segmented
          label="Jenis latar"
          fill
          value={b.type}
          options={[
            { value: 'warna', label: 'Warna' },
            { value: 'foto', label: 'Foto' },
          ]}
          onChange={(type) => edit({ type })}
        />
      )}
      {b.type === 'warna' && (
        <PaintField
          label="Warna latar"
          value={b.paint}
          onChange={(paint, tag) => edit({ paint }, tag)}
        />
      )}
      <div className="flex gap-2">
        <FileButton
          label={b.url ? 'Ganti foto latar' : 'Pakai foto sebagai latar'}
          icon={<ImagePlus />}
          accept="image/*"
          className="flex-1"
          busy={busy}
          onPick={(file) => void choose(file)}
        />
        {b.url && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-12 text-destructive"
            aria-label="Hapus foto latar"
            onClick={() => edit({ url: '', type: 'warna' })}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {b.type === 'foto' && (
        <>
          <Section title="Letak foto">
            <Range
              label="Perbesar"
              value={b.zoom}
              min={100}
              max={300}
              unit="%"
              reset={100}
              onChange={(zoom) => edit({ zoom }, 'zoom')}
            />
            <Range
              label="Geser ke samping"
              value={b.focusX}
              max={100}
              unit="%"
              reset={50}
              onChange={(focusX) => edit({ focusX }, 'x')}
            />
            <Range
              label="Geser ke atas bawah"
              value={b.focusY}
              max={100}
              unit="%"
              reset={50}
              onChange={(focusY) => edit({ focusY }, 'y')}
            />
          </Section>
          <Section title="Lapisan warna">
            <SwitchRow
              label="Lapisan warna"
              note="Supaya tulisan mudah dibaca."
              checked={b.overlay.on}
              onChange={(on) => edit({ overlay: { ...b.overlay, on } })}
            />
            {b.overlay.on && (
              <PaintField
                label="Warna lapisan"
                alpha
                value={b.overlay.paint}
                onChange={(paint, tag) =>
                  edit({ overlay: { on: true, paint } }, tag && `lapis-${tag}`)
                }
              />
            )}
          </Section>
          <Section title="Warna foto">
            <FilterField
              value={b.filter}
              url={b.url}
              onChange={(filter, tag) => edit({ filter }, tag)}
            />
          </Section>
        </>
      )}
      <Section title="Pola">
        <ChoiceTiles
          label="Pola latar"
          columns={4}
          value={b.pattern.kind}
          options={PATTERNS}
          onChange={(kind) =>
            edit({
              pattern: { ...b.pattern, kind, size: kind === 'sinar' ? 9 : 3 },
            })
          }
        />
        {b.pattern.kind !== 'tanpa' && (
          <>
            <div className="flex items-center justify-between gap-3 text-sm">
              Warna pola
              <ColorPicker
                label="Warna pola"
                compact
                value={b.pattern.color}
                onChange={(color) =>
                  edit({ pattern: { ...b.pattern, color } }, 'pola-warna')
                }
              />
            </div>
            <Range
              label="Kejelasan"
              value={b.pattern.opacity}
              max={100}
              unit="%"
              onChange={(opacity) =>
                edit({ pattern: { ...b.pattern, opacity } }, 'pola-jelas')
              }
            />
            <Range
              label="Kerapatan"
              value={b.pattern.size}
              min={1}
              max={b.pattern.kind === 'sinar' ? 30 : 12}
              step={0.1}
              onChange={(size) =>
                edit({ pattern: { ...b.pattern, size } }, 'pola-ukuran')
              }
            />
          </>
        )}
      </Section>
    </div>
  );
}

// ── Lapisan ──────────────────────────────────────────────────
export function LayersPanel({ editor }: Props) {
  const { design, set, ids } = editor;
  // Yang paling depan ditampilkan paling atas.
  const list = [...design.layers].reverse();
  const last = design.layers.length - 1;
  const drag = useDragOrder((from, to) =>
    set((current) => moveLayer(current, last - from, last - to)),
  );
  const flip = (id: string, key: 'hidden' | 'locked') =>
    set((current) =>
      editLayers(current, [id], (layer) => ({ ...layer, [key]: !layer[key] })),
    );
  if (!list.length)
    return (
      <EmptyState
        icon={Layers}
        title="Belum ada lapisan"
        note="Tambahkan teks, elemen, atau foto."
      />
    );
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        {list.length} lapisan. Yang teratas tampil paling depan.
      </p>
      <ul className="space-y-1.5">
        {list.map((layer, index) => {
          const on = ids.includes(layer.id);
          const name = layerName(layer);
          return (
            <li
              key={layer.id}
              {...drag.item(index)}
              className={cn(
                'flex items-center rounded-xl border bg-card',
                on && 'border-primary bg-primary/5',
                TARGET,
              )}
            >
              <span {...drag.handle(index)} className={HANDLE}>
                <GripVertical className="size-4" />
              </span>
              <button
                type="button"
                aria-pressed={on}
                className={cn(
                  'min-h-12 min-w-0 flex-1 truncate py-2 text-left text-sm',
                  on && 'font-semibold',
                  layer.hidden && 'text-muted-foreground line-through',
                )}
                onClick={(event) =>
                  event.shiftKey || event.ctrlKey || event.metaKey
                    ? editor.pick(layer.id, true)
                    : editor.select([layer.id], false)
                }
              >
                {name}
                {layer.group && (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    kelompok
                  </span>
                )}
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`${layer.hidden ? 'Tampilkan' : 'Sembunyikan'} ${name}`}
                onClick={() => flip(layer.id, 'hidden')}
              >
                {layer.hidden ? (
                  <EyeOff className="text-muted-foreground" />
                ) : (
                  <Eye />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`${layer.locked ? 'Buka kunci' : 'Kunci'} ${name}`}
                onClick={() => flip(layer.id, 'locked')}
              >
                {layer.locked ? (
                  <Lock className="text-primary" />
                ) : (
                  <LockOpen className="text-muted-foreground" />
                )}
              </Button>
            </li>
          );
        })}
      </ul>
      {ids.length > 0 && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 h-11 w-full"
          onClick={() => editor.setInspecting(true)}
        >
          Atur lapisan terpilih
        </Button>
      )}
    </div>
  );
}

// ── Ukuran, outlet, dan jadwal ───────────────────────────────
export interface Publish {
  outletId: string;
  startsAt: string | null;
  endsAt: string | null;
}
export function SetupPanel({
  editor,
  outlets,
  scope,
  publish,
  setPublish,
}: Props & {
  outlets: Outlet[];
  scope: string | null;
  publish: Publish;
  setPublish: (fields: Partial<Publish>) => void;
}) {
  return (
    <div className="space-y-5">
      <Field
        label="Nama banner"
        htmlFor="banner-nama"
        note="Dipakai di daftar banner dan dibacakan pembaca layar."
      >
        <Input
          id="banner-nama"
          className="h-12"
          maxLength={80}
          placeholder="Promo akhir pekan"
          value={editor.design.name}
          onChange={(event) =>
            editor.set(
              (design) => ({ ...design, name: event.target.value }),
              'nama',
            )
          }
        />
      </Field>
      <Section title="Ukuran">
        <div
          role="radiogroup"
          aria-label="Ukuran banner"
          className="grid grid-cols-3 gap-2"
        >
          {RATIOS.map(({ value, label, note }) => {
            const on = editor.design.ratio === value;
            const [w, h] = value.split(':').map(Number);
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                className={cn(
                  'flex flex-col items-center rounded-xl border px-2 pb-2.5 pt-3 text-sm font-medium',
                  on
                    ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                    : 'hover:bg-accent',
                )}
                onClick={() => editor.set((design) => setRatio(design, value))}
              >
                <span
                  aria-hidden="true"
                  className="grid h-9 place-items-center"
                >
                  <span
                    className="rounded-[3px] border-2 border-current"
                    style={{
                      width: 34 * Math.min(1, w / h),
                      height: 34 * Math.min(1, h / w),
                    }}
                  />
                </span>
                {label}
                <span className="text-xs font-normal text-muted-foreground">
                  {note}
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Tempat dan jadwal tampil">
        {!scope && (
          <Field label="Outlet">
            <SelectBox
              label="Tampil di outlet"
              value={publish.outletId}
              onChange={(outletId) => setPublish({ outletId })}
              options={optionsOf(
                outlets.filter(
                  (outlet) =>
                    outlet.selfOrderEnabled === true ||
                    String(outlet.id) === publish.outletId,
                ),
                'Semua outlet',
              )}
            />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Mulai">
            <DatePicker
              label="Tanggal mulai"
              placeholder="Langsung"
              clearable
              value={publish.startsAt ?? ''}
              onChange={(startsAt) =>
                setPublish({ startsAt: startsAt || null })
              }
            />
          </Field>
          <Field label="Sampai">
            <DatePicker
              label="Tanggal selesai"
              placeholder="Seterusnya"
              clearable
              min={publish.startsAt ?? undefined}
              value={publish.endsAt ?? ''}
              onChange={(endsAt) => setPublish({ endsAt: endsAt || null })}
            />
          </Field>
        </div>
      </Section>
    </div>
  );
}
