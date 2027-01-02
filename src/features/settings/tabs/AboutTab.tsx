import { version } from '../../../../package.json';
import { Button } from '@/components/ui/button';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import DiagnosticsPanel from '@/features/settings/components/DiagnosticsPanel';
import InstallCard from '@/features/settings/components/InstallCard';
import UpdateCard from '@/features/settings/components/UpdateCard';
import { openExternal } from '@/lib/native';

const SUPPORT = `https://wa.me/6285159686554?text=${encodeURIComponent(
  `Halo, saya butuh bantuan Moora POS versi ${version}.`,
)}`;

export default function AboutTab() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <section className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
          <img src="/logo.svg" alt="" className="size-14 shrink-0 sm:size-16" />
          <div className="min-w-0">
            <h3 className="text-lg font-bold leading-tight sm:text-xl">
              Moora POS
            </h3>
            <p className="mt-0.5 text-sm font-medium text-primary">
              Versi {version}
            </p>
            <p className="mt-1 text-sm leading-snug text-muted-foreground">
              Dikembangkan oleh Ahmad Abdul Basith, S.Tr.I.P.
            </p>
          </div>
        </section>
        <InstallCard />
        <UpdateCard />
        <section className="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
          <h3 className="font-semibold">Butuh bantuan?</h3>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
            Kirim tangkapan layar halaman ini supaya masalahnya lebih cepat
            ditemukan.
          </p>
          <Button
            className="mt-4 h-12 w-full bg-[#157347] text-white hover:bg-[#115c39] sm:w-auto"
            onClick={() => void openExternal(SUPPORT)}
          >
            <WhatsAppIcon className="!size-5" />
            Chat WhatsApp
          </Button>
        </section>
      </div>
      <DiagnosticsPanel />
    </div>
  );
}
