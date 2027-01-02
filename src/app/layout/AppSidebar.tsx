import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LogOut, Search, X } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { homePath, ROLE_LABEL } from '@/domain/roles';
import { useMedia } from '@/hooks/use-media';
import { usePermissions } from '@/hooks/use-permissions';
import { useBackClose } from '@/lib/back';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { isActivePath, useNavGroups, type NavGroup, type NavItem } from './nav';
import { initials } from '@/lib/initials';
import { useDrawerDrag } from './use-drawer-drag';

interface Props {
  /** Disembunyikan di layar lebar: halaman kasir dan menu mendatar. */
  hidden: boolean;
  /** Ciut menjadi deretan ikon di layar lebar. */
  mini: boolean;
  light: boolean;
  mobileOpen: boolean;
  storeName: string;
  logo: string;
  openBills: number;
  onClose: () => void;
  onMini: () => void;
  onLogout: () => void;
}

const ORDERS = '/admin/orders';
/** Ruang di atas dan bawah daftar yang tertutup pudaran tepi. */
const EDGE = 24;

export default function AppSidebar({
  hidden,
  mini,
  light,
  mobileOpen,
  storeName,
  logo,
  openBills,
  onClose,
  onMini,
  onLogout,
}: Props) {
  const t = useT();
  const navigate = useNavigate();
  const { who, authData, role } = usePermissions();
  const { pathname } = useLocation();
  const wide = useMedia('(min-width: 1024px)');
  const groups = useNavGroups();
  const current = groups.find((group) =>
    group.items.some((item) => isActivePath(item.path, pathname)),
  )?.label;
  const [open, setOpen] = useState(current);
  const [query, setQuery] = useState('');
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const docked = wide && !hidden;
  const small = mini && docked && !mobileOpen;
  const drag = useDrawerDrag(panel, mobileOpen && !docked, onClose);

  useEffect(() => {
    setOpen(current);
    setQuery('');
  }, [current, pathname]);
  // Menu aktif sudah terlihat sejak bingkai pertama. Hanya daftarnya yang digulir, karena scrollIntoView ikut
  // menggeser halaman di belakang laci.
  const reveal = useCallback(() => {
    const box = list.current;
    const active = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !active) return;
    const frame = box.getBoundingClientRect();
    const row = active.getBoundingClientRect();
    const above = row.top - frame.top - EDGE;
    const below = row.bottom - frame.bottom + EDGE;
    if (above < 0) box.scrollTop += above;
    else if (below > 0) box.scrollTop += below;
  }, []);
  useLayoutEffect(() => {
    if (mobileOpen) reveal();
  }, [mobileOpen, reveal]);
  useEffect(() => {
    // Di layar lebar kelompoknya baru terbuka setelah halaman berganti, jadi tunggu animasinya selesai.
    const timer = setTimeout(reveal, 300);
    return () => clearTimeout(timer);
  }, [pathname, reveal]);
  useBackClose(mobileOpen, onClose);

  const words = query.trim().toLowerCase();
  const found = useMemo(
    () =>
      words
        ? groups
            .flatMap((group) => group.items.map((item) => ({ item, group })))
            .filter(({ item, group }) =>
              `${t(group.label)} ${t(item.label)} ${t(item.note)}`
                .toLowerCase()
                .includes(words),
            )
        : [],
    [groups, words, t],
  );

  const count = (item: NavItem) =>
    item.path === ORDERS &&
    openBills > 0 && (
      <span className="sb-count">{openBills > 99 ? '99+' : openBills}</span>
    );
  const link = (item: NavItem, caption?: string) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.path === '/admin'}
      aria-label={small ? t(item.label) : undefined}
      title={small ? t(item.label) : undefined}
      className="sb-link"
    >
      <span className="sb-chip" aria-hidden="true">
        <item.icon />
      </span>
      <span className="sb-label">
        {t(item.label)}
        {caption && <small>{caption}</small>}
      </span>
      {count(item)}
    </NavLink>
  );

  const group = (entry: NavGroup) => {
    if (entry.items.length === 1) return link(entry.items[0]);
    const inside = entry.label === current;
    const waiting =
      openBills > 0 && entry.items.some((item) => item.path === ORDERS);
    if (small)
      return (
        <MiniGroup
          key={entry.label}
          group={entry}
          active={inside}
          waiting={waiting ? openBills : 0}
          render={link}
        />
      );
    const shown = open === entry.label;
    return (
      <div key={entry.label} className="sb-group">
        <button
          type="button"
          className="sb-link"
          aria-expanded={shown}
          data-inside={inside || undefined}
          onClick={() => setOpen(shown ? undefined : entry.label)}
        >
          <span className="sb-chip" aria-hidden="true">
            <entry.icon />
          </span>
          <span className="sb-label">{t(entry.label)}</span>
          {!shown && waiting && (
            <span className="sb-count">
              {openBills > 99 ? '99+' : openBills}
            </span>
          )}
          <ChevronRight aria-hidden="true" className="sb-chevron" />
        </button>
        <div className="sb-sub" data-open={shown}>
          <div>
            <ul>
              {entry.items.map((item) => (
                <li key={item.path}>{link(item)}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  };

  const name = authData.name || authData.username || '-';
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-slate-950/60 transition-opacity duration-300',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
          docked && 'hidden',
        )}
      />
      <aside
        ref={panel}
        id="app-sidebar"
        aria-label={t('Menu aplikasi')}
        {...drag}
        className={cn(
          'sb-panel fixed bottom-[--sab] left-[--sal] top-[--sat] z-50 touch-pan-y',
          docked
            ? small
              ? 'w-[5.25rem]'
              : 'w-[17.5rem]'
            : 'w-[min(19.25rem,88vw)]',
          docked || mobileOpen
            ? 'translate-x-0'
            : 'invisible -translate-x-[calc(100%+var(--sal))]',
        )}
      >
        <div
          className="sb"
          data-drawer={!docked || undefined}
          data-mini={small}
          data-look={light ? 'terang' : undefined}
        >
          <div className="sb-head">
            <Link
              to={homePath(who)}
              aria-label={storeName}
              className="flex min-w-0 flex-1 items-center gap-3 data-[mini=true]:flex-none"
              data-mini={small}
            >
              <span className="sb-logo">
                <img src={logo} alt="" />
              </span>
              {!small && (
                <span className="min-w-0">
                  <span className="sb-name">{storeName}</span>
                  <span className="sb-tag">{t('Kasir Multi Outlet')}</span>
                </span>
              )}
            </Link>
            {!docked && (
              <button
                type="button"
                aria-label={t('Tutup menu')}
                className="sb-icon"
                onClick={onClose}
              >
                <X />
              </button>
            )}
          </div>

          {!small && (
            <div className="sb-search">
              <Search aria-hidden="true" />
              <input
                type="text"
                inputMode="search"
                enterKeyHint="go"
                autoComplete="off"
                spellCheck={false}
                aria-label={t('Cari halaman')}
                placeholder={t('Cari halaman')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && found[0])
                    navigate(found[0].item.path);
                  if (event.key === 'Escape') setQuery('');
                }}
              />
              {query && (
                <button
                  type="button"
                  aria-label={t('Hapus pencarian')}
                  onClick={() => setQuery('')}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          )}

          <nav
            ref={list}
            aria-label={t('Navigasi utama')}
            className="sb-scroll"
          >
            <div className="sb-section">
              {words
                ? found.map(({ item, group: parent }) =>
                    link(
                      item,
                      parent.items.length > 1 ? t(parent.label) : undefined,
                    ),
                  )
                : groups.map(group)}
              {words && !found.length && (
                <p className="px-3 py-6 text-center text-sm opacity-80">
                  {t('Menu tidak ditemukan.')}
                </p>
              )}
            </div>
          </nav>

          <div className="sb-foot">
            <span className="sb-avatar" title={small ? name : undefined}>
              {initials(name)}
            </span>
            {!small && (
              <span className="min-w-0 flex-1">
                <span className="sb-name !text-sm">{name}</span>
                <span className="sb-tag">{role && ROLE_LABEL[role]}</span>
              </span>
            )}
            <button
              type="button"
              aria-label={t('Keluar dari akun')}
              title={t('Keluar')}
              className="sb-icon"
              onClick={onLogout}
            >
              <LogOut />
            </button>
          </div>
          {docked && (
            <button
              type="button"
              className="sb-toggle"
              aria-label={t(small ? 'Lebarkan menu' : 'Ciutkan menu')}
              onClick={onMini}
            >
              <ChevronLeft />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

interface MiniProps {
  group: NavGroup;
  active: boolean;
  waiting: number;
  render: (item: NavItem) => React.ReactNode;
}

/** Kelompok menu saat sidebar ciut: isinya terbuka sebagai panel di samping ikon. */
function MiniGroup({ group, active, waiting, render }: MiniProps) {
  const t = useT();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const hover = (next: boolean) => (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? 60 : 180);
  };
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="sb-link"
          aria-label={t(group.label)}
          aria-current={active ? 'page' : undefined}
          onPointerEnter={hover(true)}
          onPointerLeave={hover(false)}
        >
          <span className="sb-chip" aria-hidden="true">
            <group.icon />
          </span>
          {waiting > 0 && (
            <span className="sb-count">{waiting > 99 ? '99+' : waiting}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={14}
        className="w-64 border-0 bg-transparent p-0 shadow-none"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={hover(true)}
        onPointerLeave={hover(false)}
      >
        <div className="sb !h-auto rounded-2xl p-2 shadow-modal">
          <p className="sb-name px-2.5 pb-2 pt-1.5 !text-sm">
            {t(group.label)}
          </p>
          <div className="sb-sub" data-open="true">
            <div>{group.items.map(render)}</div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
