import { useState } from 'react';
import { ChartColumn, ChartLine } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ChartData } from '@/domain/sales';
import { useT } from '@/lib/i18n';
import { rp } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Urutan warna tetap: sudah diperiksa untuk buta warna di latar terang dan gelap. */
export const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
const color = (i: number) => `var(--series-${i + 1})`;
export const shortNumber = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
const tick = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };
const KINDS = [['batang', ChartColumn, 'Grafik batang'], ['garis', ChartLine, 'Grafik garis']] as const;

interface Props { chart: ChartData; loading?: boolean; empty?: string }

/** Grafik dari waktu ke waktu. Pengguna memilih batang atau garis; isinya juga tersedia sebagai tabel. */
export default function TrendChart({ chart, loading, empty = 'Belum ada penjualan di periode ini.' }: Props) {
  const t = useT();
  const [kind, setKind] = useState<'batang' | 'garis'>('batang');
  const { labels, series, notes } = chart;
  const text = (n: number) => (chart.money ? rp(n) : n.toLocaleString('id-ID'));
  if (!series.some(s => s.values.some(v => v > 0))) return <p className="py-16 text-center text-sm text-muted-foreground">{t(loading ? 'Memuat data...' : empty)}</p>;
  const data = labels.map((label, i) => ({ label, note: notes?.[i], ...Object.fromEntries(series.map((s, n) => [`s${n}`, s.values[i]])) }));
  const many = series.length > 1;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {many && <ul className="flex flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">{series.map((s, i) => <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3 rounded-sm" style={{ background: color(i) }} />{s.name}</li>)}</ul>}
        <div role="group" aria-label={t('Bentuk grafik')} className="ml-auto flex rounded-lg border p-0.5">{KINDS.map(([id, Icon, label]) => <button key={id} type="button" aria-label={t(label)} aria-pressed={kind === id} onClick={() => setKind(id)} className={cn('grid h-10 w-11 place-items-center rounded-md', kind === id ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}><Icon className="size-4" /></button>)}</div>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barCategoryGap={labels.length > 40 ? 1 : '18%'} barGap={2}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} tick={tick} />
            <YAxis tickFormatter={shortNumber} tickLine={false} axisLine={false} tick={tick} allowDecimals={false} />
            <Tooltip cursor={kind === 'batang' ? { fill: 'hsl(var(--muted))' } : { stroke: 'hsl(var(--muted-foreground))' }} content={({ active, payload }) => active && payload?.length ? (
              <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"><p className="text-muted-foreground">{payload[0].payload.label}</p>
                {series.map((s, i) => <p key={s.name} className="flex items-center gap-2">{many && <span aria-hidden="true" className="size-2 rounded-sm" style={{ background: color(i) }} />}{many && <span className="flex-1">{s.name}</span>}<b className="tabular-nums">{text(payload[0].payload[`s${i}`])}</b></p>)}
                {payload[0].payload.note && <p>{payload[0].payload.note}</p>}</div>) : null} />
            {series.map((s, i) => (kind === 'batang'
              ? <Bar key={s.name} dataKey={`s${i}`} name={s.name} fill={color(i)} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              : <Line key={s.name} dataKey={`s${i}`} name={s.name} type="linear" stroke={color(i)} strokeWidth={2} dot={labels.length <= 10 && { r: 4, fill: color(i), strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 text-muted-foreground">{t('Lihat sebagai tabel')}</summary>
        <div className="overflow-x-auto"><table className="mt-2 w-full">{many && <thead><tr className="text-muted-foreground"><th />{series.map(s => <th key={s.name} className="pl-3 pb-1 text-right font-medium">{s.name}</th>)}</tr></thead>}
          <tbody>{data.map((row, i) => series.some(s => s.values[i]) && <tr key={row.label} className="border-t"><td className="py-1.5">{row.label}</td>{series.map(s => <td key={s.name} className="whitespace-nowrap pl-3 text-right tabular-nums">{text(s.values[i])}</td>)}{row.note && <td className="whitespace-nowrap pl-3 text-right text-muted-foreground">{row.note}</td>}</tr>)}</tbody></table></div>
      </details>
    </>
  );
}
