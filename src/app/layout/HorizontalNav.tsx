import { ChevronDown } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { isActivePath, useNavGroups } from './nav';

/** Menu mendatar untuk layar lebar; di ponsel tetap memakai laci samping. */
export default function HorizontalNav() {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <nav
      aria-label={t('Navigasi utama')}
      className="hidden shrink-0 gap-1 overflow-x-auto border-b bg-card/80 px-6 py-2 lg:flex"
    >
      {useNavGroups().map((g) => {
        const active = g.items.some((i) => isActivePath(i.path, pathname));
        const cls = cn(
          'flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium',
          active
            ? 'bg-primary/10 text-primary'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground',
        );
        if (g.items.length === 1)
          return (
            <NavLink
              key={g.label}
              to={g.items[0].path}
              end={g.items[0].path === '/admin'}
              className={cls}
            >
              <g.icon className="size-4" />
              {t(g.items[0].label)}
            </NavLink>
          );
        return (
          <DropdownMenu key={g.label}>
            <DropdownMenuTrigger className={cls}>
              <g.icon className="size-4" />
              {t(g.label)}
              <ChevronDown className="size-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              {g.items.map((i) => (
                <DropdownMenuItem
                  key={i.path}
                  onSelect={() => navigate(i.path)}
                  className={cn(
                    'gap-2.5 py-2',
                    isActivePath(i.path, pathname) &&
                      'font-semibold text-primary',
                  )}
                >
                  <i.icon className="size-4 opacity-70" />
                  {t(i.label)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}
