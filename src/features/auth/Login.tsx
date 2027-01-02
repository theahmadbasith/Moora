/** Halaman login: identitas aplikasi di kiri, kartu login di kanan. */
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  ChartLine,
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  ShoppingCart,
  Sun,
  User,
} from 'lucide-react';
import LanguageMenu from '@/app/layout/LanguageMenu';
import { homePath } from '@/domain/roles';
import { readSession, sessionWho } from '@/hooks/use-permissions';
import { updateConfig, useAppConfig } from '@/lib/app-config';
import { useT } from '@/lib/i18n';
import './login.css';

const FEATURES = [
  [ShoppingCart, 'Kasir online & offline'],
  [Boxes, 'Stok per outlet'],
  [ChartLine, 'Laporan penjualan'],
] as const;

/** Dua huruf o di logo Moora, menyambung seperti lambang tak terhingga. */
const INFINITY =
  'M677 89C648 55 607 35 561 35C480 35 414 101 414 183C414 264 480 330 561 330C622 330 660 306 693 263C715 235 735 202 754 169L737 158Q731 151 740 147L819 112Q829 109 828 119L826 207Q825 217 817 212L797 199C777 232 755 265 728 290C755 315 791 330 829 330C911 330 977 264 977 183C977 101 911 35 829 35C767 35 722 66 693 115C652 185 620 251 561 251C523 251 492 220 492 182C492 144 523 113 561 113C591 113 616 132 629 162L677 89Z';

/** Firebase dimuat setelah halaman tampil, supaya formulir login muncul tanpa menunggunya. */
const WARM_UP_MS = 1500;
const loadAuth = () => import('./auth');

export default function Login() {
  const t = useT();
  const navigate = useNavigate();
  const dark = useAppConfig().theme === 'dark';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const restore = () =>
      loadAuth()
        .then(({ restoreSession }) => restoreSession())
        .then((session) => {
          const who = sessionWho(session);
          if (who.role) navigate(homePath(who), { replace: true });
        })
        .catch(console.error);
    // Yang sudah pernah masuk langsung diteruskan. Selain itu formulirnya tampil dulu.
    const timer = setTimeout(restore, readSession().role ? 0 : WARM_UP_MS);
    return () => clearTimeout(timer);
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!username.trim() || !password)
      return setError('Username dan kata sandi wajib diisi.');
    setBusy(true);
    setError('');
    try {
      const { login } = await loadAuth();
      const session = await login(username.trim(), password);
      navigate(homePath(sessionWho(session)), { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-ornament" aria-hidden="true">
        <span />
        <span />
        <span />
        <svg className="infinity" viewBox="414 35 563 295">
          <path d={INFINITY} />
        </svg>
        <svg
          className="ground"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
        >
          <path
            className="wave"
            d="M0 8C230 14 330 118 700 120S1180 96 1440 152V160H0Z"
          />
          <path className="line" d="M0 8C230 14 330 118 700 120" />
        </svg>
      </div>
      <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-[1300px] flex-col px-4 pb-[--sab] pt-[--sat] sm:px-10">
        <div className="flex items-center justify-end gap-1 pt-3 text-slate-600 dark:text-slate-300">
          <LanguageMenu />
          <button
            type="button"
            aria-label={t(dark ? 'Mode terang' : 'Mode gelap')}
            onClick={() => updateConfig({ theme: dark ? 'light' : 'dark' })}
            className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-500/10"
          >
            {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center gap-12 py-6 lg:justify-between">
          <section className="hidden max-w-[520px] lg:block">
            <div className="flex items-center gap-6">
              <img
                src="/logo.svg"
                alt="Logo Moora POS"
                width={92}
                height={92}
                className="h-[92px] w-[92px] object-contain drop-shadow-xl"
              />
              <div>
                <p className="text-[42px] font-extrabold leading-tight tracking-[1px] text-[hsl(var(--brand-ink))] dark:text-white">
                  Moora POS
                </p>
                <p className="mt-1 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Kasir Multi Outlet
                </p>
              </div>
            </div>
            <p className="mt-11 flex items-center gap-3 text-[10.5px] font-bold tracking-[2px] text-slate-600 dark:text-slate-400">
              <span className="h-0.5 w-7 bg-[#e0ad3b]" />
              {t('SISTEM KASIR MULTI OUTLET')}
            </p>
            <p className="mt-4 text-[38px] font-bold leading-[1.27] tracking-[-1px] text-[hsl(var(--brand-ink))] dark:text-white">
              {t('Transaksi cepat.')}
              <br />
              <span className="text-primary">
                {t('Semua outlet terkendali.')}
              </span>
            </p>
            <p className="mt-5 text-[14px] leading-[1.8] text-slate-600 dark:text-slate-400">
              {t(
                'Kelola penjualan, stok, dan laporan semua merek dan outlet dalam satu aplikasi.',
              )}
            </p>
            <ul className="mt-7 flex flex-wrap gap-2">
              {FEATURES.map(([Icon, text]) => (
                <li
                  key={text}
                  className="flex items-center gap-2 rounded-full border border-primary/15 bg-white/80 py-2 pl-3 pr-3.5 text-[11.5px] text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary">
                    <Icon className="size-3.5" />
                  </span>
                  {t(text)}
                </li>
              ))}
            </ul>
          </section>

          <div className="w-full max-w-[460px]">
            <div className="mb-6 flex items-center justify-center gap-3 lg:hidden">
              <img
                src="/logo.svg"
                alt=""
                width={48}
                height={48}
                className="h-12 w-12 object-contain"
              />
              <div>
                <p className="text-xl font-extrabold tracking-[0.5px] text-[hsl(var(--brand-ink))] dark:text-white">
                  Moora POS
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t('Kasir Multi Outlet')}
                </p>
              </div>
            </div>
            <div className="login-card">
              <div className="login-heading">
                <h1 className="login-title">{t('Selamat Datang Kembali')}</h1>
                <p className="login-description">
                  {t('Silakan login menggunakan username dan kata sandi Anda.')}
                </p>
              </div>
              <form className="login-fields" noValidate onSubmit={submit}>
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/50 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    {t(error)}
                  </div>
                )}
                <div>
                  <label htmlFor="login-username" className="mb-2 block">
                    Username
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6b88b5]" />
                    <input
                      id="login-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={64}
                      enterKeyHint="next"
                      disabled={busy}
                      placeholder={t('Masukkan username')}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full border pl-11 pr-4"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="login-password" className="mb-2 block">
                    {t('Kata sandi atau PIN')}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6b88b5]" />
                    <input
                      id="login-password"
                      name="password"
                      type={visible ? 'text' : 'password'}
                      autoComplete="current-password"
                      maxLength={128}
                      enterKeyHint="go"
                      disabled={busy}
                      placeholder={t('Masukkan kata sandi atau PIN')}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full border pl-11 pr-12"
                    />
                    <button
                      type="button"
                      aria-label={t(
                        visible
                          ? 'Sembunyikan kata sandi'
                          : 'Tampilkan kata sandi',
                      )}
                      aria-pressed={visible}
                      onClick={() => setVisible(!visible)}
                      className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-[#6b88b5]"
                    >
                      {visible ? (
                        <EyeOff className="size-[18px]" />
                      ) : (
                        <Eye className="size-[18px]" />
                      )}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={busy} className="login-submit">
                  {busy ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {t('Memproses…')}
                    </>
                  ) : (
                    <>
                      Login
                      <ArrowRight className="size-[18px]" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
        <footer className="border-t border-primary/15 py-4 text-center text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-500 lg:text-left">
          © {new Date().getFullYear()} Moora POS · Kasir Multi Outlet
        </footer>
      </main>
    </div>
  );
}
