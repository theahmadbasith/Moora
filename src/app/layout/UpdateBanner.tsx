import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { updateReady, updateTarget, useUpdates } from '@/lib/updates';

const KEY = 'moora_pembaruan_ditunda';

/** Pemberitahuan versi baru. Ditutup sekali untuk tiap versi, dan tidak pernah muncul di layar kasir. */
export default function UpdateBanner() {
  const state = useUpdates();
  const navigate = useNavigate();
  const { search } = useLocation();
  // Halaman Tentang sudah menampilkan pembaruan yang sama lengkap dengan catatannya.
  const shown = search.includes('tab=tentang');
  const [later, setLater] = useState(() => localStorage.getItem(KEY));
  const version = state.release?.version;
  if (shown || !updateTarget() || !updateReady(state) || later === version)
    return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 pl-4">
      <ArrowUpCircle className="size-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm font-medium leading-snug">
        Moora POS {version} sudah tersedia
      </p>
      <Button
        className="h-10"
        onClick={() => navigate('/admin/settings?tab=tentang')}
      >
        Perbarui
      </Button>
      <button
        type="button"
        aria-label="Nanti saja"
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
        onClick={() => {
          localStorage.setItem(KEY, version!);
          setLater(version!);
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
