import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartData } from '@/domain/sales';
import { shortNumber } from './TrendChart';

const TICK = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };

/** Batang satu deret dengan yang tertinggi ditonjolkan, untuk jam dan hari yang urutannya tetap. */
export default function ColumnChart({
  chart,
  empty,
  format,
}: {
  chart: ChartData;
  empty: string;
  format: (value: number) => string;
}) {
  const values = chart.series[0]?.values ?? [];
  const max = Math.max(...values, 0);
  if (!max)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  const rows = chart.labels.map((label, index) => ({
    label,
    value: values[index],
  }));
  return (
    <>
      <div className="h-56 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rows}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="hsl(var(--border))"
              strokeOpacity={0.7}
            />
            <XAxis
              dataKey="label"
              tick={TICK}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={6}
              tickFormatter={(label: string) =>
                label.endsWith('.00') ? label.slice(0, 2) : label.slice(0, 3)
              }
            />
            <YAxis
              tick={TICK}
              tickLine={false}
              axisLine={false}
              width={46}
              tickFormatter={shortNumber}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as
                  (typeof rows)[number] | undefined;
                return active && row ? (
                  <div className="rounded-xl border bg-popover px-3 py-2 text-sm shadow-modal">
                    <p className="text-muted-foreground">{row.label}</p>
                    <p className="font-semibold tabular-nums">
                      {format(row.value)}
                    </p>
                  </div>
                ) : null;
              }}
            />
            <Bar
              dataKey="value"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            >
              {rows.map((row) => (
                <Cell
                  key={row.label}
                  fill="var(--series-1)"
                  fillOpacity={row.value === max ? 1 : 0.45}
                />
              ))}
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{chart.title}</caption>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{format(row.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
