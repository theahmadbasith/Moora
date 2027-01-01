import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  DEFAULT_CONFIG,
  updateConfig,
  useAppConfig,
  type AppConfig,
} from '@/lib/app-config';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Flag, LANGUAGES } from './LanguageMenu';

const OPTIONS: {
  key: 'theme' | 'screen' | 'sidebar' | 'navLayout' | 'contentLayout';
  title: string;
  wide?: boolean;
  items: [string, string][];
}[] = [
  {
    key: 'theme',
    title: 'Mode Tema',
    items: [
      ['light', 'Terang'],
      ['dark', 'Gelap'],
    ],
  },
  {
    key: 'screen',
    title: 'Layar Perangkat',
    items: [
      ['on', 'Selalu menyala'],
      ['auto', 'Ikuti perangkat'],
    ],
  },
  {
    key: 'sidebar',
    title: 'Warna Sidebar',
    items: [
      ['brand', 'Warna toko'],
      ['light', 'Putih'],
    ],
  },
  // Menu mendatar dan isi berbingkai hanya terlihat di layar lebar.
  {
    key: 'navLayout',
    title: 'Tata Letak Menu',
    wide: true,
    items: [
      ['vertical', 'Vertikal'],
      ['horizontal', 'Horizontal'],
    ],
  },
  {
    key: 'contentLayout',
    title: 'Tata Letak Konten',
    wide: true,
    items: [
      ['full', 'Penuh'],
      ['boxed', 'Kotak'],
    ],
  },
];

function Choice({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

export default function CustomizationDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const config = useAppConfig();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full max-w-[360px] flex-col gap-0 p-0">
        <SheetHeader className="space-y-0.5 border-b px-5 py-4 text-left">
          <SheetTitle className="text-base font-bold">
            {t('Kustomisasi')}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {t('Sesuaikan tampilan di perangkat ini.')}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <section>
            <h3 className="mb-3 text-sm font-semibold">{t('Bahasa')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <Choice
                  key={l.value}
                  active={config.language === l.value}
                  onClick={() => updateConfig({ language: l.value })}
                >
                  <Flag language={l.value} />
                  {l.label}
                </Choice>
              ))}
            </div>
          </section>
          {OPTIONS.map((o) => (
            <section key={o.key} className={cn(o.wide && 'max-lg:hidden')}>
              <h3 className="mb-3 text-sm font-semibold">{t(o.title)}</h3>
              <div className="grid grid-cols-2 gap-2">
                {o.items.map(([value, label]) => (
                  <Choice
                    key={value}
                    active={config[o.key] === value}
                    onClick={() =>
                      updateConfig({ [o.key]: value } as Partial<AppConfig>)
                    }
                  >
                    {t(label)}
                  </Choice>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="border-t p-5">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => updateConfig(DEFAULT_CONFIG)}
          >
            <RotateCcw />
            {t('Kembalikan ke Bawaan')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
