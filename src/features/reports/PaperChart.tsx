import type { ChartData } from '@/domain/sales';
import { shortNumber } from '@/components/charts/TrendChart';
import { seriesOf } from '@/domain/theme';
import { currentHue } from '@/hooks/use-theme-color';

const W = 704,
  H = 190,
  LEFT = 46,
  TOP = 8,
  BOTTOM = 22;
/** Angka sumbu yang bulat: 1, 2, atau 5 kali pangkat sepuluh. */
function axisStep(max: number): number {
  const raw = Math.max(max, 1) / 4;
  const base = 10 ** Math.floor(Math.log10(raw));
  return Math.max(1, ([1, 2, 5, 10].find((n) => n * base >= raw) ?? 10) * base);
}

/** Grafik batang untuk kertas. Digambar sendiri supaya tajam di printer dan ikut di gambar yang dibagikan. */
export default function PaperChart({
  chart: { title, labels, series },
}: {
  chart: ChartData;
}) {
  const max = Math.max(...series.flatMap((s) => s.values), 0);
  if (!max) return null;
  const colors = seriesOf(currentHue());
  const step = axisStep(max);
  const top = Math.ceil(max / step) * step;
  const plot = H - TOP - BOTTOM;
  const slot = (W - LEFT) / labels.length;
  const bar = Math.min(26, Math.max(1, (slot * 0.76) / series.length));
  const y = (v: number) => TOP + plot * (1 - v / top);
  const every = Math.ceil(labels.length / 16);
  return (
    <section className="chart">
      <h2>{title}</h2>
      {series.length > 1 && (
        <p>
          {series.map((s, i) => (
            <span key={s.name} style={{ marginRight: 16 }}>
              <i style={{ background: colors[i] }} />
              {s.name}
            </span>
          ))}
        </p>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={title}
        fontSize="11"
        fill="#555"
      >
        {Array.from(
          { length: Math.round(top / step) + 1 },
          (_, i) => i * step,
        ).map((v) => (
          <g key={v}>
            <line
              x1={LEFT}
              x2={W}
              y1={y(v)}
              y2={y(v)}
              stroke={v ? '#ddd' : '#111'}
            />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end">
              {shortNumber(v)}
            </text>
          </g>
        ))}
        {labels.map((label, i) => (
          <g key={label}>
            {series.map(
              (s, n) =>
                s.values[i] > 0 && (
                  <rect
                    key={s.name}
                    x={LEFT + slot * (i + 0.5) + bar * (n - series.length / 2)}
                    y={y(s.values[i])}
                    width={Math.max(1, bar - (bar > 4 ? 1.5 : 0))}
                    height={y(0) - y(s.values[i])}
                    fill={colors[n]}
                  />
                ),
            )}
            {i % every === 0 && (
              <text x={LEFT + slot * (i + 0.5)} y={H - 6} textAnchor="middle">
                {label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </section>
  );
}
