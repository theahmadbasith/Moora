import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  CreditCard,
  Database,
  Info,
  LayoutGrid,
  Printer,
  Store,
  ToggleRight,
  type LucideIcon,
} from 'lucide-react';
import { ReceiptRp } from '@/components/ui/rupiah-icons';
import { PageSkeleton } from '@/components/SkeletonLoaders';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { isOutletRole } from '@/domain/roles';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const StoreInfoTab = lazy(
  () => import('@/features/settings/tabs/StoreInfoTab'),
);
const ReceiptSettingsTab = lazy(
  () => import('@/features/settings/tabs/ReceiptSettingsTab'),
);
const PrinterSettingsTab = lazy(
  () => import('@/features/settings/tabs/PrinterSettingsTab'),
);
const PaymentMethodsTab = lazy(
  () => import('@/features/settings/tabs/PaymentMethodsTab'),
);
const DataBackupTab = lazy(
  () => import('@/features/settings/tabs/DataBackupTab'),
);
const WidgetTab = lazy(() => import('@/features/settings/tabs/WidgetTab'));
const AboutTab = lazy(() => import('@/features/settings/tabs/AboutTab'));
const OutletFeaturesTab = lazy(
  () => import('@/features/settings/tabs/OutletFeaturesTab'),
);

/** `device`: tersimpan di perangkat, jadi kasir dan dapur juga boleh mengaturnya. */
const TABS: {
  id: string;
  label: string;
  note: string;
  icon: LucideIcon;
  device?: boolean;
}[] = [
  {
    id: 'toko',
    label: 'Informasi Toko',
    note: 'Nama, logo, pajak, dan warna aplikasi',
    icon: Store,
  },
  {
    id: 'fitur',
    label: 'Fitur Outlet',
    note: 'Cara melayani, dapur, self order, dan ojek online',
    icon: ToggleRight,
  },
  {
    id: 'struk',
    label: 'Struk',
    note: 'Tata letak, teks, dan logo struk',
    icon: ReceiptRp,
  },
  {
    id: 'printer',
    label: 'Printer',
    note: 'Printer struk, dapur, dan label di perangkat ini',
    icon: Printer,
    device: true,
  },
  {
    id: 'widget',
    label: 'Widget Layar Utama',
    note: 'Buka kasir, pesanan, dan laporan dari layar utama Android',
    icon: LayoutGrid,
    device: true,
  },
  {
    id: 'pembayaran',
    label: 'Metode Pembayaran',
    note: 'Tunai, transfer, e-wallet, dan QRIS',
    icon: CreditCard,
  },
  {
    id: 'data',
    label: 'Data & Backup',
    note: 'Backup, impor, dan ekspor data',
    icon: Database,
  },
  {
    id: 'tentang',
    label: 'Tentang',
    note: 'Versi aplikasi dan bantuan',
    icon: Info,
    device: true,
  },
];

export default function Settings() {
  const t = useT();
  const { canEdit, role } = usePermissions();
  const hasEditAccess = canEdit('settings');
  const storeSettings = useDbQuery<StoreSettings>('storeSettings')?.[0];
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter((tab) => !isOutletRole(role) || tab.device);
  const active = tabs.find((tab) => tab.id === params.get('tab'));

  if (!active) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setParams({ tab: tab.id })}
            className="flex items-center gap-3.5 rounded-2xl border bg-card p-4 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <tab.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t(tab.label)}</span>
              <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">
                {t(tab.note)}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={t('Kembali ke pengaturan')}
          onClick={() => setParams({})}
          className="grid size-11 shrink-0 place-items-center rounded-xl border bg-card hover:bg-accent"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold leading-tight">
            {t(active.label)}
          </h2>
          <p className="truncate text-sm text-muted-foreground">
            {t(active.note)}
          </p>
        </div>
      </div>
      <Suspense key={active.id} fallback={<PageSkeleton />}>
        {active.id === 'toko' && <StoreInfoTab hasEditAccess={hasEditAccess} />}
        {active.id === 'fitur' && (
          <OutletFeaturesTab hasEditAccess={hasEditAccess} />
        )}
        {active.id === 'struk' && (
          <ReceiptSettingsTab
            storeSettings={storeSettings}
            hasEditAccess={hasEditAccess}
          />
        )}
        {active.id === 'printer' && (
          <PrinterSettingsTab
            hasEditAccess={hasEditAccess || isOutletRole(role)}
          />
        )}
        {active.id === 'pembayaran' && (
          <PaymentMethodsTab hasEditAccess={hasEditAccess} />
        )}
        {active.id === 'data' && (
          <DataBackupTab hasEditAccess={hasEditAccess} />
        )}
        {active.id === 'widget' && <WidgetTab />}
        {active.id === 'tentang' && <AboutTab />}
      </Suspense>
    </div>
  );
}
