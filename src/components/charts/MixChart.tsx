import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from 'recharts';
import { MIX_GROUPS, type MenuMix, type MixRow } from '@/domain/menu-report';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';
import { shortNumber } from './TrendChart';

const TICK = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };
/** Letak nama kelompok di sudut grafik, sesuai arah sumbunya. */
const CORNERS = {
  peluang: 'left-14 top-2',
  bintang: 'right-3 top-2 text-right',
  tinjau: 'bottom-10 left-14',
  laris: 'bottom-10 right-3 text-right',
} as const;

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: MixRow;
}

/**
 * Tiap titik satu menu: makin ke kanan makin laris, makin ke atas makin untung.
 * Kelompoknya dibaca dari letak titik, jadi tidak bergantung pada warna.
 */
export default function MixChart({ mix }: { mix: MenuMix }) {
  const sold = useMemo(() => mix.rows.filter((row) => row.quantity > 0), [mix]);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = sold.find((row) => row.id === picked) ?? sold[0];
  if (!shown)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Belum ada menu terjual di periode ini.
      </p>
    );
  const group = MIX_GROUPS.find((entry) => entry.id === shown.group)!;

  const dot = ({ cx = 0, cy = 0, payload }: DotProps) => {
    const active = payload?.id === shown.id;
    return (
      <g
        className="cursor-pointer"
        onClick={() => setPicked(payload?.id ?? null)}
        onMouseEnter={() => setPicked(payload?.id ?? null)}
      >
        {/* Bidang sentuh lebih besar dari titiknya supaya mudah diketuk. */}
        <circle cx={cx} cy={cy} r={16} fill="transparent" />
        <circle
          cx={cx}
          cy={cy}
          r={active ? 8 : 5.5}
          fill="var(--series-1)"
          fillOpacity={active ? 1 : 0.72}
          stroke="hsl(var(--card))"
          strokeWidth={2}
        />
      </g>
    );
  };

  return (
    <div>
      <div
        role="status"
        className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl bg-muted/60 px-4 py-3 text-sm"
      >
        <b className="text-base">{shown.name}</b>
        <span className="tabular-nums">
          {shown.quantity.toLocaleString('id-ID')} terjual
        </span>
        <span className="tabular-nums">Untung {rp(shown.unit)} per porsi</span>
        <span className="text-muted-foreground">{group.label}</span>
      </div>
      <div className="relative h-72 sm:h-80">
        {MIX_GROUPS.map(({ id, label }) => (
          <span
            key={id}
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute z-10 max-w-[38%] rounded bg-card px-1 text-xs font-semibold leading-tight',
              id === shown.group ? 'text-foreground' : 'text-muted-foreground',
              CORNERS[id],
            )}
          >
            {label}
          </span>
        ))}
        {/* Isinya sama dengan daftar menu di bawahnya, jadi pembaca layar memakai daftar itu. */}
        <div aria-hidden="true" className="size-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                type="number"
                dataKey="quantity"
                domain={[0, 'dataMax + 1']}
                allowDecimals={false}
                tick={TICK}
                tickLine={false}
                axisLine={{ stroke: 'hsl(var(--border))' }}
              />
              <YAxis
                type="number"
                dataKey="unit"
                width={52}
                tick={TICK}
                tickLine={false}
                axisLine={false}
                tickFormatter={shortNumber}
              />
              <ReferenceLine
                x={mix.popular}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
              />
              <ReferenceLine
                y={mix.profitable}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
              />
              <Scatter
                data={sold}
                shape={dot as never}
                isAnimationActive={false}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>
      <p className="mt-1 text-center text-xs text-muted-foreground">
        Ke kanan makin laris, ke atas makin untung per porsi
      </p>
    </div>
  );
}
