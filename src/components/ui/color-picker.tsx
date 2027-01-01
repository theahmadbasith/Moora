import * as React from 'react';
import { Check, Pipette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PopPanel } from '@/components/ui/pop-panel';
import {
  cleanHex,
  hexToHsv,
  hsvToHex,
  readableOn,
  type Hsv,
} from '@/domain/color';
import { cn } from '@/lib/utils';

const SWATCHES = [
  '#ffffff',
  '#f1f5f9',
  '#94a3b8',
  '#475569',
  '#0f172a',
  '#000000',
  '#fecaca',
  '#ef4444',
  '#b91c1c',
  '#fed7aa',
  '#f97316',
  '#c2410c',
  '#fef08a',
  '#eab308',
  '#a16207',
  '#bbf7d0',
  '#22c55e',
  '#15803d',
  '#bae6fd',
  '#0983fc',
  '#1d4ed8',
  '#ddd6fe',
  '#8b5cf6',
  '#6d28d9',
  '#fbcfe8',
  '#ec4899',
  '#be185d',
  '#e7d3c0',
  '#92603a',
  '#4a2c17',
];

interface EyeDropperLike {
  open: () => Promise<{ sRGBHex: string }>;
}
interface Props {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  className?: string;
  compact?: boolean;
}

/** Posisi jari di dalam kotak, 0 sampai 1. */
function pointIn(event: React.PointerEvent<HTMLElement>): [number, number] {
  const box = event.currentTarget.getBoundingClientRect();
  return [
    Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
    Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
  ];
}

export function ColorPanel({
  value,
  onChange,
}: Pick<Props, 'value' | 'onChange'>) {
  const safe = cleanHex(value) ?? '#0983fc';
  // Rona disimpan sendiri karena hitam, putih, dan abu-abu tidak punya rona.
  const [hsv, setHsv] = React.useState<Hsv>(() => hexToHsv(safe));
  const [text, setText] = React.useState(safe);
  const sent = React.useRef(safe);

  React.useEffect(() => {
    if (safe === sent.current) return;
    sent.current = safe;
    setHsv(hexToHsv(safe));
    setText(safe);
  }, [safe]);

  const send = (next: Hsv) => {
    const hex = hsvToHex(next);
    setHsv(next);
    setText(hex);
    sent.current = hex;
    onChange(hex);
  };
  const sendHex = (hex: string) => send(hexToHsv(hex));
  const drag = (apply: (x: number, y: number) => void) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      apply(...pointIn(event));
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        apply(...pointIn(event));
    },
  });
  const nudge = (
    event: React.KeyboardEvent,
    apply: (dx: number, dy: number) => void,
  ) => {
    const move = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[event.key];
    if (!move) return;
    event.preventDefault();
    apply(
      move[0] * (event.shiftKey ? 10 : 2),
      move[1] * (event.shiftKey ? 10 : 2),
    );
  };
  const Dropper = (
    window as unknown as { EyeDropper?: new () => EyeDropperLike }
  ).EyeDropper;

  return (
    <div className="mx-auto w-full max-w-[22rem] space-y-3 p-1 sm:w-64">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Kepekatan dan kecerahan"
        aria-valuenow={Math.round(hsv.s)}
        aria-valuetext={`Kepekatan ${Math.round(hsv.s)}%, kecerahan ${Math.round(hsv.v)}%`}
        className="relative h-40 cursor-crosshair touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
        }}
        onKeyDown={(event) =>
          nudge(event, (dx, dy) =>
            send({
              ...hsv,
              s: Math.min(100, Math.max(0, hsv.s + dx)),
              v: Math.min(100, Math.max(0, hsv.v + dy)),
            }),
          )
        }
        {...drag((x, y) => send({ ...hsv, s: x * 100, v: (1 - y) * 100 }))}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            background: hsvToHex(hsv),
          }}
        />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Rona"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        className="relative h-5 cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{
          background:
            'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
        }}
        onKeyDown={(event) =>
          nudge(event, (dx) => send({ ...hsv, h: (hsv.h + dx + 360) % 360 }))
        }
        {...drag((x) => send({ ...hsv, h: Math.min(359.9, x * 360) }))}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
          style={{
            left: `${(hsv.h / 360) * 100}%`,
            background: `hsl(${hsv.h} 100% 50%)`,
          }}
        />
      </div>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="size-11 shrink-0 rounded-lg border"
          style={{ background: hsvToHex(hsv) }}
        />
        <input
          type="text"
          aria-label="Kode warna"
          value={text}
          maxLength={7}
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 font-mono text-base uppercase outline-none focus:border-primary sm:text-sm"
          onChange={(event) => {
            setText(event.target.value);
            const hex = cleanHex(event.target.value);
            if (hex && event.target.value.replace('#', '').length === 6)
              sendHex(hex);
          }}
          onBlur={() => {
            const hex = cleanHex(text);
            if (hex) sendHex(hex);
            else setText(safe);
          }}
        />
        {Dropper && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Ambil warna dari layar"
            onClick={() =>
              void new Dropper().open().then(
                (result) => sendHex(result.sRGBHex),
                () => {},
              )
            }
          >
            <Pipette />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`Warna ${color}`}
            aria-pressed={color === safe}
            className="grid aspect-square place-items-center rounded-lg border transition-transform active:scale-90"
            style={{ background: color, color: readableOn(color) }}
            onClick={() => sendHex(color)}
          >
            {color === safe && <Check className="size-4" />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Pemilih warna Moora: bidang warna, rona, kode, pipet, dan warna siap pakai. */
export function ColorPicker({
  value,
  onChange,
  label,
  className,
  compact,
}: Props) {
  const [open, setOpen] = React.useState(false);
  const shown = cleanHex(value) ?? '#0983fc';
  return (
    <PopPanel
      open={open}
      onOpenChange={setOpen}
      title={label}
      trigger={
        <button
          type="button"
          aria-label={`${label}: ${shown}`}
          className={cn(
            'flex h-12 items-center gap-2.5 rounded-xl border border-input bg-card px-2 text-sm transition-[border-color,box-shadow] hover:border-primary/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20 aria-expanded:border-primary',
            compact ? 'w-12 justify-center' : 'w-full pr-3.5',
            className,
          )}
        >
          <span
            aria-hidden="true"
            className="size-8 shrink-0 rounded-lg border"
            style={{ background: shown }}
          />
          {!compact && <span className="font-mono uppercase">{shown}</span>}
        </button>
      }
    >
      <ColorPanel value={shown} onChange={onChange} />
    </PopPanel>
  );
}
