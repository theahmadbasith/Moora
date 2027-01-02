import { useId, useState } from 'react';
import { ChartColumn, ChartSpline, Table2 } from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartData } from '@/domain/sales';
import { useT } from '@/lib/i18n';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Warna pertama mengikuti tema toko. Urutan sisanya diperiksa untuk buta warna di theme.test.ts. */
const color = (index: number): string => `var(--series-${index + 1})`;

export function shortNumber(value: number): string {
  if (value >= 1e9)
    return `${(value / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  if (value >= 1e6)
    return `${(value / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  return value >= 1e3 ? `${Math.round(value / 1e3)} rb` : String(value);
}

const TICK = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };
type Kind = 'batang' | 'garis' | 'tabel';
const KINDS = [
  ['garis', ChartSpline, 'Grafik garis'],
  ['batang', ChartColumn, 'Grafik batang'],
  ['tabel', Table2, 'Lihat sebagai tabel'],
] as const;

interface Props {
  chart: ChartData;
  loading?: boolean;
  empty?: string;
}
type Row = { label: string; note?: string; before?: number } & Record<
  string,
  string | number | undefined
>;

/** Grafik dari waktu ke waktu. Pengguna memilih batang, garis, atau tabel dengan isi yang sama. */
export default function TrendChart({
  chart,
  loading,
  empty = 'Belum ada penjualan di periode ini.',
}: Props) {
  const t = useT();
  const [kind, setKind] = useState<Kind>('garis');
  const fade = useId().replace(/:/g, '');
  const { labels, series, notes, before } = chart;
  const text = (value: number): string =>
    chart.money ? rp(value) : value.toLocaleString('id-ID');
  const filled = series.some((item) => item.values.some((value) => value > 0));
  if (!filled)
    return (
      <p className="grid h-56 place-items-center text-center text-sm text-muted-foreground">
        {t(loading ? 'Memuat data...' : empty)}
      </p>
    );

  const data: Row[] = labels.map((label, index) => ({
    label,
    note: notes?.[index],
    before: before?.[index],
    ...Object.fromEntries(
      series.map((item, order) => [`s${order}`, item.values[index]]),
    ),
  }));
  const many = series.length > 1;

  return (
    <div>
      <div className="mb-3 flex items-start gap-3">
        <ul className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {(many || before) &&
            series.map((item, index) => (
              <li key={item.name} className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-sm"
                  style={{ background: color(index) }}
                />
                <span className="truncate">
                  {before && !many ? t('Periode ini') : item.name}
                </span>
              </li>
            ))}
          {before && (
            <li className="flex items-center gap-1.5 text-muted-foreground">
              <span
                aria-hidden="true"
                className="w-4 border-t-2 border-dashed border-muted-foreground/70"
              />
              {t('Periode sebelumnya')}
            </li>
          )}
        </ul>
        <div
          role="group"
          aria-label={t('Bentuk grafik')}
          className="flex shrink-0 rounded-lg border p-0.5"
        >
          {KINDS.map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              aria-label={t(label)}
              aria-pressed={kind === id}
              onClick={() => setKind(id)}
              className={cn(
                'grid size-9 place-items-center rounded-md',
                kind === id
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>

      {kind === 'tabel' ? (
        <div
          role="region"
          aria-label="Tabel grafik"
          tabIndex={0}
          className="max-h-72 overflow-auto rounded-xl border"
        >
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">
                  {t('Waktu')}
                </th>
                {series.map((item) => (
                  <th
                    key={item.name}
                    className="px-3 py-2 text-right font-medium"
                  >
                    {item.name}
                  </th>
                ))}
                {before && (
                  <th className="px-3 py-2 text-right font-medium">
                    {t('Sebelumnya')}
                  </th>
                )}
                {notes && (
                  <th className="px-3 py-2 text-right font-medium">
                    {t('Jumlah')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.map(
                (row, index) =>
                  (series.some((item) => item.values[index]) ||
                    !!row.before) && (
                    <tr key={row.label} className="border-t">
                      <td className="whitespace-nowrap px-3 py-2">
                        {row.label}
                      </td>
                      {series.map((item) => (
                        <td
                          key={item.name}
                          className="whitespace-nowrap px-3 py-2 text-right tabular-nums"
                        >
                          {text(item.values[index])}
                        </td>
                      ))}
                      {before && (
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground">
                          {text(row.before ?? 0)}
                        </td>
                      )}
                      {notes && (
                        <td className="whitespace-nowrap px-3 py-2 text-right text-muted-foreground">
                          {row.note}
                        </td>
                      )}
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={data}
              margin={{ top: 8, right: 6, left: -6, bottom: 0 }}
              barCategoryGap={labels.length > 40 ? 1 : '22%'}
              barGap={2}
            >
              <defs>
                <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color(0)} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={color(0)} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="hsl(var(--border))"
                strokeOpacity={0.7}
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                minTickGap={18}
                tickMargin={8}
                tick={TICK}
              />
              <YAxis
                tickFormatter={shortNumber}
                tickLine={false}
                axisLine={false}
                tick={TICK}
                allowDecimals={false}
                tickCount={5}
              />
              <Tooltip
                cursor={
                  kind === 'batang'
                    ? { fill: 'hsl(var(--muted) / 0.7)' }
                    : { stroke: 'hsl(var(--muted-foreground) / 0.6)' }
                }
                content={({ active, payload }) => {
                  const row = active
                    ? (payload?.[0]?.payload as Row | undefined)
                    : undefined;
                  if (!row) return null;
                  return (
                    <div className="min-w-36 rounded-xl border bg-popover px-3 py-2.5 text-xs shadow-pop">
                      <p className="mb-1 font-medium text-muted-foreground">
                        {row.label}
                      </p>
                      {series.map((item, index) => (
                        <p
                          key={item.name}
                          className="flex items-center gap-2 py-0.5"
                        >
                          {many && (
                            <>
                              <span
                                aria-hidden="true"
                                className="size-2 rounded-sm"
                                style={{ background: color(index) }}
                              />
                              <span className="flex-1 pr-2">{item.name}</span>
                            </>
                          )}
                          <b className={cn('tabular-nums', !many && 'text-sm')}>
                            {text(Number(row[`s${index}`]))}
                          </b>
                        </p>
                      ))}
                      {row.note && <p>{row.note}</p>}
                      {row.before !== undefined && (
                        <p className="mt-1 border-t pt-1 text-muted-foreground">
                          {t('Sebelumnya')}{' '}
                          <span className="tabular-nums">
                            {text(row.before)}
                          </span>
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              {/* Lengkungnya monoton: melewati setiap angka dan tidak pernah melebihi puncak atau turun di bawah nol. */}
              {series.map((item, index) => {
                const shared = {
                  dataKey: `s${index}`,
                  name: item.name,
                  isAnimationActive: false,
                } as const;
                if (kind === 'batang')
                  return (
                    <Bar
                      key={item.name}
                      {...shared}
                      fill={color(index)}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  );
                // Satu titik saja tidak membentuk garis, jadi titiknya digambar.
                const dot =
                  labels.length === 1
                    ? { r: 5, fill: color(index), strokeWidth: 0 }
                    : false;
                const active = {
                  r: 6,
                  fill: color(index),
                  stroke: 'hsl(var(--card))',
                  strokeWidth: 3,
                };
                return many ? (
                  <Line
                    key={item.name}
                    {...shared}
                    type="monotone"
                    stroke={color(index)}
                    strokeWidth={3}
                    strokeLinecap="round"
                    dot={dot}
                    activeDot={active}
                  />
                ) : (
                  <Area
                    key={item.name}
                    {...shared}
                    type="monotone"
                    stroke={color(index)}
                    strokeWidth={3}
                    strokeLinecap="round"
                    fill={`url(#${fade})`}
                    dot={dot}
                    activeDot={active}
                  />
                );
              })}
              {before && (
                <Line
                  dataKey="before"
                  name="Sebelumnya"
                  type="monotone"
                  stroke="hsl(var(--muted-foreground))"
                  strokeOpacity={0.7}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
