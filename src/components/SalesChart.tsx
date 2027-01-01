import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useT } from '@/lib/i18n';
import { rp } from '@/lib/money';

const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
const tick = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };

export default function SalesChart({ series, loading }: { series: { label: string; total: number; count: number }[]; loading?: boolean }) {
  const t = useT();
  if (!series.some(p => p.total > 0)) return <p className="py-16 text-center text-sm text-muted-foreground">{t(loading ? 'Memuat data...' : 'Belum ada penjualan di periode ini.')}</p>;
  return (
    <>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} tick={tick} />
            <YAxis tickFormatter={short} tickLine={false} axisLine={false} tick={tick} />
            <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={({ active, payload }) => active && payload?.length ? (
              <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"><p className="text-muted-foreground">{payload[0].payload.label}</p><p className="font-semibold">{rp(payload[0].payload.total)}</p><p>{payload[0].payload.count} {t('transaksi')}</p></div>) : null} />
            <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">{t('Lihat sebagai tabel')}</summary>
        <table className="mt-2 w-full"><tbody>{series.filter(p => p.count).map(p => <tr key={p.label} className="border-t"><td className="py-1.5">{p.label}</td><td className="text-right tabular-nums">{rp(p.total)}</td><td className="text-right tabular-nums">{p.count}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}
