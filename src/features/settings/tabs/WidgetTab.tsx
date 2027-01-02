import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  LayoutGrid,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import type { NavItem } from '@/app/layout/nav';
import AppOnlyNote from '@/components/AppOnlyNote';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { SectionCard } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import {
  MAX_SHORTCUTS,
  moveShortcut,
  toggleShortcut,
  widgetColors,
  type WidgetColors,
  type WidgetLook,
} from '@/domain/widget';
import {
  useShortcutItems,
  useWidgetConfig,
} from '@/features/widget/use-widget-sync';
import {
  installedWidgets,
  pinWidget,
  saveWidget,
  sendWidget,
  shortLabel,
} from '@/features/widget/widget';
import { useThemeHue } from '@/hooks/use-theme-color';
import { usePermissions } from '@/hooks/use-permissions';
import { hasNativeBridge } from '@/lib/native-bridge';
import { cn } from '@/lib/utils';

const LOOKS: { value: WidgetLook; label: string }[] = [
  { value: 'tema', label: 'Warna tema' },
  { value: 'terang', label: 'Terang' },
  { value: 'gelap', label: 'Gelap' },
];
type Kind = 'menu' | 'penjualan';

/** Contoh yang ukurannya sama dengan tata letak di android-native/res/layout. */
function Preview({
  items,
  colors,
}: {
  items: NavItem[];
  colors: WidgetColors;
}) {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-sm rounded-3xl px-2 py-2.5 shadow-card ring-1 ring-black/5"
      style={{ background: colors.background, color: colors.text }}
    >
      {items.length ? (
        <div className="grid grid-cols-4 gap-y-2.5">
          {items.map((item) => (
            <div key={item.path} className="grid justify-items-center gap-1">
              <span
                className="grid size-11 place-items-center rounded-[14px]"
                style={{ background: colors.chip, color: colors.icon }}
              >
                <item.icon className="size-[22px]" />
              </span>
              <span className="w-full truncate px-0.5 text-center text-[11px]">
                {shortLabel(item)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p
          className="px-4 py-6 text-center text-[13px]"
          style={{ color: colors.soft }}
        >
          Pilih minimal satu menu.
        </p>
      )}
    </div>
  );
}

export default function WidgetTab() {
  const config = useWidgetConfig();
  const items = useShortcutItems();
  const hue = useThemeHue();
  const { canView } = usePermissions();
  const native = hasNativeBridge();
  const [installed, setInstalled] = useState({ menu: 0, penjualan: 0 });
  const colors = widgetColors(hue, config.look);
  const chosen = config.paths
    .map((path) => items.find((item) => item.path === path))
    .filter((item): item is NavItem => !!item);
  const paths = chosen.map((item) => item.path);

  const refresh = useCallback(() => {
    if (native)
      void installedWidgets()
        .then(setInstalled)
        .catch(() => undefined);
  }, [native]);
  useEffect(() => {
    refresh();
    // Peluncur menampilkan jendelanya sendiri; jumlahnya dibaca lagi setelah kembali.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  const pin = async (kind: Kind) => {
    try {
      await sendWidget(items, hue);
      if (!(await pinWidget(kind)))
        toast.info(
          'Layar utama ini tidak bisa dipasangi dari aplikasi. Tekan lama layar utama, pilih Widget, lalu cari Moora POS.',
        );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const pinButton = (kind: Kind) => (
    <Button
      variant={installed[kind] ? 'outline' : 'default'}
      className="h-12 w-full"
      disabled={!native || (kind === 'menu' && !chosen.length)}
      onClick={() => void pin(kind)}
    >
      {installed[kind] ? 'Pasang satu lagi' : 'Pasang di layar utama'}
    </Button>
  );

  return (
    <div className="space-y-4">
      {!native && (
        <AppOnlyNote
          title="Widget ada di aplikasi Android"
          targets={['android']}
        >
          Browser dan Windows tidak bisa memasang widget Android. Pasang Moora
          POS di tablet atau ponsel, lalu buka halaman ini di sana.
        </AppOnlyNote>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <SectionCard
          title="Menu cepat"
          note={`${chosen.length} dari ${MAX_SHORTCUTS} dipilih. Empat pertama juga muncul saat ikon aplikasi ditekan lama.`}
          icon={LayoutGrid}
        >
          {chosen.length > 0 && (
            <ol className="mb-4 divide-y rounded-xl border">
              {chosen.map((item, index) => (
                <li
                  key={item.path}
                  className="flex items-center gap-3 p-1.5 pl-3"
                >
                  <item.icon className="size-[18px] shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {item.label}
                  </span>
                  {([-1, 1] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      aria-label={`Geser ${item.label} ke ${step < 0 ? 'atas' : 'bawah'}`}
                      disabled={
                        step < 0 ? index === 0 : index === chosen.length - 1
                      }
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent disabled:opacity-30"
                      onClick={() =>
                        saveWidget({
                          paths: moveShortcut(paths, item.path, step),
                        })
                      }
                    >
                      {step < 0 ? (
                        <ArrowUp className="size-4" />
                      ) : (
                        <ArrowDown className="size-4" />
                      )}
                    </button>
                  ))}
                </li>
              ))}
            </ol>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {items.map((item) => {
              const on = paths.includes(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={!on && paths.length >= MAX_SHORTCUTS}
                  onClick={() =>
                    saveWidget({ paths: toggleShortcut(paths, item.path) })
                  }
                  className={cn(
                    'flex h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm font-medium transition-colors disabled:opacity-45',
                    on
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'hover:bg-accent',
                  )}
                >
                  <item.icon className="size-[18px] shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {on && <Check className="size-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Tampilan" note="Warnanya mengikuti tema toko.">
            <Segmented
              label="Tampilan widget"
              options={LOOKS}
              value={config.look}
              onChange={(look) => saveWidget({ look })}
            />
            <div className="my-4 rounded-2xl bg-muted/60 p-4">
              <Preview items={chosen} colors={colors} />
            </div>
            {pinButton('menu')}
          </SectionCard>

          {canView('reports') && (
            <SectionCard
              title="Penjualan hari ini"
              note="Angkanya diperbarui selama aplikasi terbuka."
              icon={TrendingUp}
            >
              <label className="mb-4 flex min-h-11 cursor-pointer items-center gap-3">
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">Tampilkan angkanya</span>
                  <span className="block leading-snug text-muted-foreground">
                    Terlihat oleh siapa pun yang membuka layar utama.
                  </span>
                </span>
                <Switch
                  aria-label="Tampilkan penjualan di widget"
                  checked={config.showSales}
                  onCheckedChange={(showSales) => saveWidget({ showSales })}
                />
              </label>
              {pinButton('penjualan')}
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}
