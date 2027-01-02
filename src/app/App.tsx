import { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { toast } from 'sonner';
import SystemBars from './layout/SystemBars';
import { Toaster } from '@/components/ui/sonner';
import ErrorBoundary from '@/components/ErrorBoundary';
import { homePath } from '@/domain/roles';
import { readSession, sessionWho } from '@/hooks/use-permissions';
import { useThemeColor } from '@/hooks/use-theme-color';
import { readConfig } from '@/lib/app-config';
import { closeTopLayer } from '@/lib/back';
import { translate } from '@/lib/i18n';
import { closeBoot } from '@/lib/boot';
import { initNativeShell } from '@/lib/native';

const AdminApp = lazy(() => import('./AdminApp'));
const Login = lazy(() => import('@/features/auth/Login'));

/** Layar pembuka ditutup hanya setelah halaman pertama benar-benar tampil. */
function Ready() {
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(closeBoot));
  }, []);
  return null;
}

function NativeShell() {
  const navigate = useNavigate();
  useEffect(() => {
    let lastPress = 0;
    initNativeShell(() => {
      if (closeTopLayer()) return true;
      const home = homePath(sessionWho(readSession()));
      const path = window.location.pathname.replace(/\/$/, '');
      if (path !== home) {
        // `idx` diisi React Router; 0 berarti tidak ada halaman sebelumnya di aplikasi ini.
        if (window.history.state?.idx > 0) navigate(-1);
        else navigate(home, { replace: true });
        return true;
      }
      if (Date.now() - lastPress < 2000) return false;
      lastPress = Date.now();
      toast(
        translate('Tekan sekali lagi untuk keluar', readConfig().language),
        { duration: 2000 },
      );
      return true;
    });
  }, [navigate]);
  return null;
}

export default function App() {
  useThemeColor();
  return (
    <ErrorBoundary>
      <Toaster />
      <SystemBars />
      <BrowserRouter>
        <NativeShell />
        <Suspense
          fallback={
            <div className="grid h-full place-items-center">
              <span className="size-8 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
            </div>
          }
        >
          <Ready />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/admin/*" element={<AdminApp />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
