import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, ChevronRight, CreditCard, Database, Info, Printer, ReceiptText, Store, ToggleRight, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/SkeletonLoaders';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { isOutletRole } from '@/domain/roles';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const StoreInfoTab = lazy(() => import('@/features/settings/tabs/StoreInfoTab'));
const ReceiptSettingsTab = lazy(() => import('@/features/settings/tabs/ReceiptSettingsTab'));
const PrinterSettingsTab = lazy(() => import('@/features/settings/tabs/PrinterSettingsTab'));
const PaymentMethodsTab = lazy(() => import('@/features/settings/tabs/PaymentMethodsTab'));
const DataBackupTab = lazy(() => import('@/features/settings/tabs/DataBackupTab'));
const AboutTab = lazy(() => import('@/features/settings/tabs/AboutTab'));
const OutletFeaturesTab = lazy(() => import('@/features/settings/tabs/OutletFeaturesTab'));
const StockSessionsTab = lazy(() => import('@/features/settings/tabs/StockSessionsTab'));

/** `device`: tersimpan di perangkat, jadi kasir dan dapur juga boleh mengaturnya. */
const TABS: { id: string; label: string; note: string; icon: LucideIcon; device?: boolean }[] = [
  { id: 'toko', label: 'Informasi Toko', note: 'Nama, logo, pajak, dan warna aplikasi', icon: Store },
  { id: 'fitur', label: 'Fitur Outlet', note: 'Nyalakan dapur dan self order di tiap outlet', icon: ToggleRight },
  { id: 'outlet', label: 'Sesi Stok Outlet', note: 'Catat stok awal dan tutup stok harian', icon: Building2 },
  { id: 'struk', label: 'Struk', note: 'Tata letak, teks, dan logo struk', icon: ReceiptText },
  { id: 'printer', label: 'Printer', note: 'Printer struk, dapur, dan label di perangkat ini', icon: Printer, device: true },
  { id: 'pembayaran', label: 'Metode Pembayaran', note: 'Tunai, transfer, e-wallet, dan QRIS', icon: CreditCard },
  { id: 'data', label: 'Data & Backup', note: 'Backup, impor, dan ekspor data', icon: Database },
  { id: 'tentang', label: 'Tentang', note: 'Versi aplikasi dan bantuan', icon: Info, device: true },
];

export default function Settings() {
  const t = useT();
  const { canEdit, role } = usePermissions();
  const hasEditAccess = canEdit('settings');
  const storeSettings = useDbQuery<StoreSettings>('storeSettings')?.[0];
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter(tab => !isOutletRole(role) || tab.device);
  const active = tabs.find(tab => tab.id === params.get('tab'));

  if (!active) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tabs.map(tab => (
          <button key={tab.id} type="button" onClick={() => setParams({ tab: tab.id })}
            className="flex items-center gap-4 rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><tab.icon className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t(tab.label)}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t(tab.note)}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button type="button" aria-label={t('Kembali ke pengaturan')} onClick={() => setParams({})} className="grid size-10 shrink-0 place-items-center rounded-lg border bg-card hover:bg-muted"><ArrowLeft className="size-5" /></button>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{t(active.label)}</h2>
          <p className="truncate text-xs text-muted-foreground">{t(active.note)}</p>
        </div>
      </div>
      <Suspense key={active.id} fallback={<div className="space-y-3"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /></div>}>
        {active.id === 'toko' && <StoreInfoTab hasEditAccess={hasEditAccess} />}
        {active.id === 'fitur' && <OutletFeaturesTab hasEditAccess={hasEditAccess} />}
        {active.id === 'outlet' && <StockSessionsTab hasEditAccess={hasEditAccess} />}
        {active.id === 'struk' && <ReceiptSettingsTab storeSettings={storeSettings} hasEditAccess={hasEditAccess} />}
        {active.id === 'printer' && <PrinterSettingsTab hasEditAccess={hasEditAccess || isOutletRole(role)} />}
        {active.id === 'pembayaran' && <PaymentMethodsTab hasEditAccess={hasEditAccess} />}
        {active.id === 'data' && <DataBackupTab hasEditAccess={hasEditAccess} />}
        {active.id === 'tentang' && <AboutTab />}
      </Suspense>
    </div>
  );
}

/* ============================================================================
   SHARED SETTINGS COMPONENTS
============================================================================ */

/**
 * Section wrapper dengan konsistensi header
 */
export function Section({ 
  title, 
  description, 
  action, 
  hideHeader,
  children 
}: {
  title: string; 
  description?: string;
  action?: ReactNode; 
  hideHeader?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
      {!hideHeader ? (
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[15px] sm:text-base font-bold text-foreground">{title}</h2>
            {description && (
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      ) : (
        action && (
          <div className="flex items-center justify-end">
            {action}
          </div>
        )
      )}
      {children}
    </div>
  );
}

/**
 * Komponen Card pembungkus list (bersih & rapi)
 */
export function SettingCard({ 
  children, 
  className 
}: { 
  children: ReactNode; 
  className?: string;
}) {
  return (
    <div className={cn(
      'bg-card border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm',
      className
    )}>
      {children}
    </div>
  );
}

/**
 * Baris item di dalam Card
 */
export function SettingRow({ 
  label, 
  description, 
  children, 
  last 
}: {
  label: string; 
  description?: ReactNode;
  children?: ReactNode; 
  last?: boolean;
}) {
  return (
    <div className={cn(
      'flex items-center justify-between gap-4 px-4 py-3 sm:py-3.5',
      !last && 'border-b border-border/50'
    )}>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] sm:text-sm font-bold text-foreground">{label}</p>
        {description && (
          <div className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
            {description}
          </div>
        )}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}
