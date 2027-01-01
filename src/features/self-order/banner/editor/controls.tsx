import type { ReactNode } from 'react';
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react';
import { paintCss } from '@/banner/css';
import {
  NO_FILTER,
  NO_SHADOW,
  SOFT_SHADOW,
  linear,
  solid,
  type Filter,
  type Paint,
  type Shadow,
  type Stroke,
} from '@/banner/model';
import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import { SwitchRow } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        'space-y-3 border-b pb-5 last:border-0 last:pb-0',
        className,
      )}
    >
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

interface RangeProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  unit?: string;
  /** Nilai untuk tombol kembalikan. */ reset?: number;
  onChange: (value: number) => void;
}

export function Range({
  label,
  value,
  min = 0,
  max,
  step = 1,
  unit = '',
  reset,
  onChange,
}: RangeProps) {
  const shown = step < 1 ? Math.round(value * 10) / 10 : Math.round(value);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <button
          type="button"
          disabled={reset === undefined || value === reset}
          aria-label={`Kembalikan ${label}`}
          className="tabular-nums text-muted-foreground enabled:underline enabled:decoration-dotted enabled:underline-offset-4"
          onClick={() => onChange(reset!)}
        >
          {String(shown).replace('.', ',')}
          {unit}
        </button>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        className="h-9"
      />
    </div>
  );
}

/** Warna enam digit dan keburamannya dipisah karena pemilih warna tidak mengenal transparan. */
export function splitColor(color: string): { hex: string; alpha: number } {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  if (match)
    return {
      hex: `#${match[1]}`,
      alpha: match[2] ? Math.round((parseInt(match[2], 16) / 255) * 100) : 100,
    };
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color);
  return {
    hex: short
      ? `#${short
          .slice(1)
          .map((digit) => digit + digit)
          .join('')}`
      : '#ffffff',
    alpha: 100,
  };
}
export const joinColor = (hex: string, alpha: number): string =>
  alpha >= 100
    ? hex
    : hex +
      Math.round(alpha * 2.55)
        .toString(16)
        .padStart(2, '0');

const QUICK = [
  '#ffffff',
  '#0f172a',
  '#dc2626',
  '#f97316',
  '#facc15',
  '#16a34a',
  '#0891b2',
  '#1d4ed8',
  '#7e22ce',
  '#db2777',
];

export function ColorField({
  label,
  value,
  onChange,
  alpha,
}: {
  label: string;
  value: string;
  onChange: (color: string) => void;
  alpha?: boolean;
}) {
  const now = splitColor(value);
  return (
    <div>
      <p className="mb-2 text-sm">{label}</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5">
        <ColorPicker
          label={`${label} lain`}
          compact
          className="aspect-square h-auto w-full rounded-lg p-0.5 [&>span]:size-full [&>span]:rounded-md"
          value={now.hex}
          onChange={(hex) => onChange(joinColor(hex, now.alpha))}
        />
        {QUICK.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`${label} ${color}`}
            aria-pressed={now.hex.toLowerCase() === color}
            className={cn(
              'aspect-square rounded-lg border',
              now.hex.toLowerCase() === color &&
                'ring-2 ring-primary ring-offset-2 ring-offset-card',
            )}
            style={{ background: color }}
            onClick={() => onChange(joinColor(color, now.alpha))}
          />
        ))}
      </div>
      {alpha && (
        <div className="mt-2">
          <Range
            label="Kepekatan warna"
            value={now.alpha}
            max={100}
            unit="%"
            onChange={(next) => onChange(joinColor(now.hex, next))}
          />
        </div>
      )}
    </div>
  );
}

const GRADIENTS: Paint[] = [
  linear(135, '#1d4ed8', '#38bdf8'),
  linear(135, '#7c3aed', '#ec4899'),
  linear(135, '#dc2626', '#f97316'),
  linear(135, '#f59e0b', '#fde047'),
  linear(135, '#15803d', '#86efac'),
  linear(135, '#0f766e', '#5eead4'),
  linear(135, '#0f172a', '#475569'),
  linear(135, '#431407', '#c2410c'),
  linear(135, '#831843', '#fda4af'),
  linear(135, '#312e81', '#a78bfa'),
  linear(135, '#fef3c7', '#fdba74'),
  linear(135, '#e0f2fe', '#ffffff'),
];

export function PaintField({
  label,
  value,
  onChange,
  alpha,
}: {
  label: string;
  value: Paint;
  onChange: (paint: Paint, tag?: string) => void;
  alpha?: boolean;
}) {
  const pick = (type: Paint['type']) => {
    if (type === value.type) return;
    const first = value.type === 'solid' ? value.color : value.stops[0].color;
    if (type === 'solid') return onChange(solid(first));
    const stops =
      value.type === 'solid'
        ? [
            { color: first, at: 0 },
            { color: '#0f172a', at: 100 },
          ]
        : value.stops;
    onChange(type === 'linear' ? { type, angle: 135, stops } : { type, stops });
  };
  const setStop = (
    index: number,
    fields: { color?: string; at?: number },
    tag: string,
  ) => {
    if (value.type !== 'solid')
      onChange(
        {
          ...value,
          stops: value.stops.map((stop, place) =>
            place === index ? { ...stop, ...fields } : stop,
          ),
        },
        `${tag}-${index}`,
      );
  };
  return (
    <div className="space-y-3">
      <Segmented
        label={`Jenis ${label}`}
        fill
        value={value.type}
        options={[
          { value: 'solid', label: 'Polos' },
          { value: 'linear', label: 'Gradasi' },
          { value: 'radial', label: 'Lingkar' },
        ]}
        onChange={pick}
      />
      {value.type === 'solid' ? (
        <ColorField
          label={label}
          value={value.color}
          alpha={alpha}
          onChange={(color) => onChange(solid(color), 'warna')}
        />
      ) : (
        <>
          <div className="grid grid-cols-6 gap-1.5">
            {GRADIENTS.map((paint, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Gradasi ${index + 1}`}
                className="aspect-square rounded-lg border"
                style={{ background: paintCss(paint) }}
                onClick={() =>
                  paint.type === 'linear' &&
                  onChange({ ...value, stops: paint.stops })
                }
              />
            ))}
          </div>
          <div
            aria-hidden="true"
            className="h-6 rounded-lg border"
            style={{
              background: paintCss({
                type: 'linear',
                angle: 90,
                stops: value.stops,
              }),
            }}
          />
          <ul className="space-y-1">
            {value.stops.map((stop, index) => {
              const now = splitColor(stop.color);
              return (
                <li key={index} className="flex items-center gap-2">
                  <ColorPicker
                    label={`Warna gradasi ${index + 1}`}
                    compact
                    className="size-11 shrink-0"
                    value={now.hex}
                    onChange={(hex) =>
                      setStop(
                        index,
                        { color: joinColor(hex, now.alpha) },
                        'warna',
                      )
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <Slider
                      aria-label={`Letak warna ${index + 1}`}
                      max={100}
                      value={[stop.at]}
                      onValueChange={([at]) => setStop(index, { at }, 'letak')}
                      className="h-7"
                    />
                    {alpha && (
                      <Slider
                        aria-label={`Kepekatan warna ${index + 1}`}
                        max={100}
                        value={[now.alpha]}
                        onValueChange={([next]) =>
                          setStop(
                            index,
                            { color: joinColor(now.hex, next) },
                            'pekat',
                          )
                        }
                        className="h-7 opacity-70"
                      />
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 shrink-0"
                    aria-label={`Hapus warna ${index + 1}`}
                    disabled={value.stops.length < 3}
                    onClick={() =>
                      onChange({
                        ...value,
                        stops: value.stops.filter(
                          (_, place) => place !== index,
                        ),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={value.stops.length >= 6}
              onClick={() =>
                onChange({
                  ...value,
                  stops: [...value.stops, { color: '#ffffff', at: 50 }],
                })
              }
            >
              <Plus />
              Warna
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() =>
                onChange({
                  ...value,
                  stops: value.stops
                    .map((stop) => ({ ...stop, at: 100 - stop.at }))
                    .reverse(),
                })
              }
            >
              <ArrowLeftRight />
              Tukar
            </Button>
          </div>
          {value.type === 'linear' && (
            <Range
              label="Arah"
              value={value.angle}
              max={360}
              unit="°"
              onChange={(angle) => onChange({ ...value, angle }, 'arah')}
            />
          )}
        </>
      )}
    </div>
  );
}

export function StrokeField({
  value,
  onChange,
  max = 3,
  dash,
}: {
  value: Stroke;
  onChange: (stroke: Stroke, tag?: string) => void;
  max?: number;
  dash?: boolean;
}) {
  return (
    <div className="space-y-3">
      <Range
        label="Tebal garis"
        value={value.width}
        max={max}
        step={0.1}
        reset={0}
        onChange={(width) => onChange({ ...value, width }, 'garis')}
      />
      {value.width > 0 && (
        <ColorField
          label="Warna garis"
          value={value.color}
          onChange={(color) => onChange({ ...value, color }, 'warna-garis')}
        />
      )}
      {value.width > 0 && dash && (
        <SwitchRow
          label="Garis putus-putus"
          checked={value.dash}
          onChange={(on) => onChange({ ...value, dash: on })}
        />
      )}
    </div>
  );
}

export function ShadowField({
  value,
  onChange,
}: {
  value: Shadow;
  onChange: (shadow: Shadow, tag?: string) => void;
}) {
  const on = value.blur > 0 || value.x !== 0 || value.y !== 0;
  return (
    <div className="space-y-3">
      <SwitchRow
        label="Bayangan"
        checked={on}
        onChange={(next) => onChange(next ? SOFT_SHADOW : NO_SHADOW)}
      />
      {on && (
        <>
          <Range
            label="Kelembutan"
            value={value.blur}
            max={12}
            step={0.1}
            onChange={(blur) => onChange({ ...value, blur }, 'bayang-lembut')}
          />
          <div className="grid grid-cols-2 gap-4">
            <Range
              label="Ke samping"
              value={value.x}
              min={-5}
              max={5}
              step={0.1}
              reset={0}
              onChange={(x) => onChange({ ...value, x }, 'bayang-x')}
            />
            <Range
              label="Ke bawah"
              value={value.y}
              min={-5}
              max={5}
              step={0.1}
              onChange={(y) => onChange({ ...value, y }, 'bayang-y')}
            />
          </div>
          <ColorField
            label="Warna bayangan"
            alpha
            value={value.color}
            onChange={(color) => onChange({ ...value, color }, 'bayang-warna')}
          />
        </>
      )}
    </div>
  );
}

const LOOKS: { label: string; filter: Filter }[] = [
  { label: 'Asli', filter: NO_FILTER },
  {
    label: 'Cerah',
    filter: { ...NO_FILTER, brightness: 112, contrast: 105, saturate: 115 },
  },
  {
    label: 'Lezat',
    filter: { ...NO_FILTER, brightness: 104, contrast: 112, saturate: 140 },
  },
  {
    label: 'Hangat',
    filter: { ...NO_FILTER, sepia: 28, saturate: 130, brightness: 104 },
  },
  {
    label: 'Dingin',
    filter: { ...NO_FILTER, hue: 14, saturate: 90, brightness: 104 },
  },
  {
    label: 'Pudar',
    filter: { ...NO_FILTER, contrast: 82, brightness: 112, saturate: 72 },
  },
  {
    label: 'Dramatis',
    filter: { ...NO_FILTER, contrast: 140, brightness: 88, saturate: 110 },
  },
  { label: 'Klasik', filter: { ...NO_FILTER, sepia: 65, contrast: 95 } },
  {
    label: 'Hitam putih',
    filter: { ...NO_FILTER, grayscale: 100, contrast: 110 },
  },
];
const SLIDERS: [keyof Filter, string, number, number, string][] = [
  ['brightness', 'Kecerahan', 0, 200, '%'],
  ['contrast', 'Kontras', 0, 200, '%'],
  ['saturate', 'Kepekatan', 0, 200, '%'],
  ['hue', 'Rona', -180, 180, '°'],
  ['sepia', 'Kesan lama', 0, 100, '%'],
  ['grayscale', 'Hitam putih', 0, 100, '%'],
  ['blur', 'Buram', 0, 30, ''],
];

export function FilterField({
  value,
  url,
  onChange,
}: {
  value: Filter;
  url: string;
  onChange: (filter: Filter, tag?: string) => void;
}) {
  const same = (filter: Filter) =>
    SLIDERS.every(([key]) => filter[key] === value[key]);
  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Filter foto"
        className="grid grid-cols-3 gap-2"
      >
        {LOOKS.map(({ label, filter }) => (
          <button
            key={label}
            type="button"
            aria-pressed={same(filter)}
            className={cn(
              'overflow-hidden rounded-xl border text-xs font-medium',
              same(filter) && 'border-primary ring-1 ring-primary',
            )}
            onClick={() => onChange(filter)}
          >
            <img
              src={url}
              alt=""
              className="aspect-[4/3] w-full object-cover"
              style={{
                filter: `brightness(${filter.brightness}%) contrast(${filter.contrast}%) saturate(${filter.saturate}%) sepia(${filter.sepia}%) grayscale(${filter.grayscale}%) hue-rotate(${filter.hue}deg)`,
              }}
            />
            <span className="block truncate px-1 py-1.5">{label}</span>
          </button>
        ))}
      </div>
      {SLIDERS.map(([key, label, min, max, unit]) => (
        <Range
          key={key}
          label={label}
          value={value[key]}
          min={min}
          max={max}
          unit={unit}
          reset={NO_FILTER[key]}
          onChange={(next) =>
            onChange({ ...value, [key]: next }, `filter-${key}`)
          }
        />
      ))}
    </div>
  );
}

/** Tombol ikon kecil berjajar, misalnya perataan dan urutan. */
export function IconRow({
  label,
  items,
}: {
  label: string;
  items: {
    label: string;
    icon: ReactNode;
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
    /** Menjaga kotak teks tetap terpilih. */ keepFocus?: boolean;
  }[];
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border bg-card p-1"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-label={item.label}
          title={item.label}
          aria-pressed={item.active}
          disabled={item.disabled}
          onPointerDown={
            item.keepFocus ? (event) => event.preventDefault() : undefined
          }
          onClick={item.onClick}
          className={cn(
            'grid h-10 min-w-0 place-items-center rounded-lg transition-colors disabled:opacity-35 [&_svg]:size-[18px]',
            item.active
              ? 'bg-primary text-primary-foreground'
              : 'hover:bg-accent',
          )}
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
}
