import { restoreSession, watchAccount } from '@/features/auth/auth';
import { toast } from 'sonner';
import { Suspense, lazy, useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '@/app/layout/AppLayout';
import { usePermissions } from '@/hooks/use-permissions';
import { homePath, type Module } from '@/domain/roles';
import { useModuleAccess } from '@/data/features';
import { CashierSkeleton, PageSkeleton } from '@/components/SkeletonLoaders';

const Dashboard = lazy(() => import('@/features/dashboard/Dashboard'));
const Cashier = lazy(() => import('@/features/sales/cashier/Cashier'));
const Products = lazy(() => import('@/features/inventory/Products'));
const Analysis = lazy(() => import('@/features/analysis/Analysis'));
const OnlinePrices = lazy(
  () => import('@/features/online-prices/OnlinePrices'),
);
const Reports = lazy(() => import('@/features/reports/Reports'));
const Settings = lazy(() => import('@/features/settings/Settings'));
const Inventory = lazy(() => import('@/features/inventory/Inventory'));
const Ingredients = lazy(
  () => import('@/features/inventory/ingredients/Ingredients'),
);
const TransactionHistory = lazy(
  () => import('@/features/sales/TransactionHistory'),
);
const ActiveOrders = lazy(() => import('@/features/sales/ActiveOrders'));
const OutletRoute = lazy(() => import('@/features/outlets/OutletRoute'));
const OutletsPage = lazy(() => import('@/features/outlets/OutletsPage'));
const Shifts = lazy(() => import('@/features/sales/Shifts'));
const AccountsPage = lazy(() => import('@/features/outlets/AccountsPage'));
const Vouchers = lazy(() => import('@/features/sales/vouchers/Vouchers'));
const BarcodePrint = lazy(() => import('@/features/inventory/BarcodePrint'));
const RecurringBills = lazy(() => import('@/features/finance/RecurringBills'));
const PriceRules = lazy(() => import('@/features/price-rules/PriceRules'));
const Receivables = lazy(() => import('@/features/receivables/Receivables'));
const StaffPage = lazy(() => import('@/features/staff/StaffPage'));
const Expenses = lazy(() => import('@/features/finance/Expenses'));
const KitchenPage = lazy(() => import('@/features/kitchen/KitchenPage'));
const QrisDinamisMenu = lazy(() => import('@/features/sales/QrisDinamisMenu'));
const TableQr = lazy(() => import('@/features/self-order/tables/TableQr'));
const SelfOrderSettings = lazy(
  () => import('@/features/self-order/SelfOrderSettings'),
);
const BannerPromo = lazy(
  () => import('@/features/self-order/banner/BannerPromo'),
);
const BannerEditor = lazy(
  () => import('@/features/self-order/banner/BannerEditor'),
);
const Customers = lazy(() => import('@/features/sales/customers/Customers'));

// Protected Route Wrapper
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const {
    role,
    authData: { uid },
  } = usePermissions();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    restoreSession()
      .catch(console.error)
      .finally(() => setChecked(true));
  }, []);
  useEffect(() => {
    if (checked && uid)
      return watchAccount(uid, () =>
        toast.error('Akses akun ini berubah. Silakan login lagi.', {
          duration: 8000,
        }),
      );
  }, [checked, uid]);
  if (!checked) return <PageSkeleton />;
  return role ? <>{children}</> : <Navigate to="/login" replace />;
};

const ProtectedModuleRoute = ({
  children,
  moduleName,
}: {
  children: React.ReactNode;
  moduleName: Module | Module[];
}) => {
  const { who } = usePermissions();
  const canOpen = useModuleAccess();
  if ([moduleName].flat().some(canOpen)) return <>{children}</>;
  // Fitur outlet belum termuat saat halaman dibuka langsung, jadi tunggu sebentar sebelum dialihkan.
  return <LateRedirect to={homePath(who)} />;
};

function LateRedirect({ to }: { to: string }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  return late ? <Navigate to={to} replace /> : <PageSkeleton />;
}

const page = (
  moduleName: Module | Module[],
  element: React.ReactNode,
  fallback: React.ReactNode = <PageSkeleton />,
) => (
  <ProtectedModuleRoute moduleName={moduleName}>
    <Suspense fallback={fallback}>{element}</Suspense>
  </ProtectedModuleRoute>
);

export default function AdminApp() {
  return (
    <Routes>
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="" element={page('dashboard', <Dashboard />)} />
        <Route
          path="cashier"
          element={page('cashier', <Cashier />, <CashierSkeleton />)}
        />
        <Route path="orders" element={page('activeOrders', <ActiveOrders />)} />
        <Route path="kitchen" element={page('kitchen', <KitchenPage />)} />
        <Route path="qris" element={page('qris', <QrisDinamisMenu />)} />
        <Route path="shifts" element={page('shifts', <Shifts />)} />
        <Route
          path="history"
          element={page('history', <TransactionHistory />)}
        />
        <Route path="customers" element={page('customers', <Customers />)} />
        <Route path="vouchers" element={page('marketing', <Vouchers />)} />
        <Route
          path="self-order/tables"
          element={page('selfOrder', <TableQr />)}
        />
        <Route
          path="self-order/banners"
          element={page('selfOrder', <BannerPromo />)}
        />
        <Route
          path="self-order/settings"
          element={page('selfOrder', <SelfOrderSettings />)}
        />
        <Route path="products" element={page('products', <Products />)} />
        <Route
          path="inventory"
          element={page(
            ['stockIn', 'stockOut', 'stockOpname', 'suppliers'],
            <Inventory />,
          )}
        />
        <Route path="ingredients" element={page('stockIn', <Ingredients />)} />
        <Route path="barcode" element={page('tools', <BarcodePrint />)} />
        <Route path="outlets" element={page('outlets', <OutletsPage />)} />
        <Route
          path="outlets/:id/rute"
          element={page('outlets', <OutletRoute />)}
        />
        <Route path="accounts" element={page('accounts', <AccountsPage />)} />
        <Route path="bills" element={page('expenses', <RecurringBills />)} />
        <Route path="price-rules" element={page('marketing', <PriceRules />)} />
        <Route
          path="receivables"
          element={page('receivables', <Receivables />)}
        />
        <Route
          path="staff"
          element={page(['attendance', 'staff'], <StaffPage />)}
        />
        <Route path="expenses" element={page('expenses', <Expenses />)} />
        <Route path="reports" element={page('reports', <Reports />)} />
        <Route
          path="online-prices"
          element={page('outlets', <OnlinePrices />)}
        />
        <Route path="analysis" element={page('reports', <Analysis />)} />
        <Route path="settings" element={page('settings', <Settings />)} />
      </Route>
      <Route
        path="self-order/banners/:id"
        element={
          <ProtectedRoute>{page('selfOrder', <BannerEditor />)}</ProtectedRoute>
        }
      />
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}

function HomeRedirect() {
  return <Navigate to={homePath(usePermissions().who)} replace />;
}
