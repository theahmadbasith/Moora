import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Store } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CART_DRAFT_KEY,
  switchOutlet,
  usePermissions,
} from '@/hooks/use-permissions';
import { db } from '@/lib/firebase';
import { useT } from '@/lib/i18n';

/** Pilihan outlet untuk kasir atau dapur yang memegang lebih dari satu outlet. */
export default function OutletSwitcher() {
  const t = useT();
  const {
    authData: { outletIds = [], outletId },
  } = usePermissions();
  const [outlets, setOutlets] = useState<
    { id: string; name: string; active: boolean }[]
  >([]);
  const key = outletIds.join(',');
  useEffect(() => {
    if (outletIds.length < 2) return;
    let alive = true;
    Promise.all(
      outletIds.map(async (id) => {
        const data = (await getDoc(doc(db, 'outlets', id))).data();
        return {
          id,
          name: data?.name ?? id,
          active: !!data && data.is_active !== false,
        };
      }),
    )
      .then((list) => {
        if (alive) setOutlets(list);
      })
      .catch((e) => console.error('[outlet]', e?.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja hanya saat kunci ini berubah
  }, [key]);
  if (outletIds.length < 2) return null;

  const choose = (id: string) => {
    const cart = JSON.parse(localStorage.getItem(CART_DRAFT_KEY) || '{}').lines;
    if (Array.isArray(cart) && cart.length) {
      toast.error(
        t('Selesaikan atau kosongkan keranjang sebelum pindah outlet.'),
      );
      return;
    }
    switchOutlet(id);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('Pindah outlet')}
        className="flex h-10 max-w-44 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Store className="size-4 shrink-0 text-primary" />
        <span className="truncate max-sm:hidden">
          {outlets.find((o) => o.id === outletId)?.name ?? t('Outlet')}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {outlets.map((o) => (
          <DropdownMenuItem
            key={o.id}
            disabled={!o.active}
            className="gap-3 py-2.5"
            onSelect={() => choose(o.id)}
          >
            <span className="min-w-0 flex-1 truncate">
              {o.name}
              {!o.active && ` (${t('Nonaktif')})`}
            </span>
            {o.id === outletId && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
