import { MessageCircle } from 'lucide-react';
import { version } from '../../../../package.json';
import { Button } from '@/components/ui/button';
import DiagnosticsPanel from '@/features/settings/components/DiagnosticsPanel';
import { openExternal } from '@/lib/native';

const SUPPORT = 'https://wa.me/6285159686554';

export default function AboutTab() {
  const facts = [
    ['Versi', version],
    ['Pengembang', 'Ahmad Abdul Basith, S.Tr.I.P.'],
  ];
  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-2xl border bg-card p-5">
        <div className="flex items-center gap-4">
          <img src="/logo.svg" alt="" className="size-16" />
          <div>
            <h3 className="text-xl font-bold">Moora POS</h3>
            <p className="text-sm text-muted-foreground">
              Kasir, stok, dapur, dan self order untuk banyak outlet.
            </p>
          </div>
        </div>
        <dl className="mt-5 divide-y border-t text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="rounded-2xl border bg-card p-5">
        <h3 className="mb-1 font-semibold">Keadaan perangkat</h3>
        <DiagnosticsPanel />
      </section>
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-5">
        <div className="min-w-48 flex-1">
          <h3 className="font-semibold">Butuh bantuan?</h3>
          <p className="text-sm text-muted-foreground">
            Kirim tangkapan layar halaman ini supaya masalah lebih cepat
            ditemukan.
          </p>
        </div>
        <Button className="h-12" onClick={() => void openExternal(SUPPORT)}>
          <MessageCircle />
          Chat WhatsApp
        </Button>
      </section>
    </div>
  );
}
