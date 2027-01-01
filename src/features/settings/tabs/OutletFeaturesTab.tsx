import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import FeatureToggles, {
  outletFeatures,
  type OutletFeatures,
} from '@/features/outlets/FeatureToggles';
import { dbUpdate, useDbTable, type Outlet } from '@/hooks/db-hooks';

function OutletCard({
  outlet,
  editable,
}: {
  outlet: Outlet;
  editable: boolean;
}) {
  const [draft, setDraft] = useState<OutletFeatures | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await dbUpdate('outlets', outlet.id!, draft);
      setDraft(null);
      toast.success(`Fitur ${outlet.name} disimpan.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <section
      aria-label={outlet.name}
      className="space-y-4 rounded-2xl border bg-card p-5"
    >
      <h3 className="text-base font-semibold">
        {outlet.name}
        {outlet.isActive === false && (
          <span className="font-normal text-muted-foreground"> (nonaktif)</span>
        )}
      </h3>
      <FeatureToggles
        id={String(outlet.id)}
        value={draft ?? outletFeatures(outlet)}
        disabled={!editable || saving}
        onChange={(patch) =>
          setDraft({ ...(draft ?? outletFeatures(outlet)), ...patch })
        }
      />
      {draft && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-12"
            disabled={saving}
            onClick={() => setDraft(null)}
          >
            Batal
          </Button>
          <Button
            className="h-12 flex-1"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving && <Loader2 className="animate-spin" />}Simpan perubahan
          </Button>
        </div>
      )}
    </section>
  );
}

export default function OutletFeaturesTab({
  hasEditAccess,
}: {
  hasEditAccess: boolean;
}) {
  const { rows: outlets, loading } = useDbTable<Outlet>('outlets');
  if (loading)
    return (
      <div
        aria-label="Memuat outlet"
        className="h-64 animate-pulse rounded-2xl bg-muted"
      />
    );
  if (!outlets.length)
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        Belum ada outlet. Buat dulu di menu Merek & Outlet.
      </p>
    );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm">
        <p className="min-w-0 flex-1 text-muted-foreground">
          Fitur dinyalakan per outlet. Siapa yang boleh memakainya diatur di
          akun masing-masing.
        </p>
        <Button asChild variant="outline" className="h-11">
          <Link to="/admin/accounts">Atur hak akses akun</Link>
        </Button>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {outlets.map((o) => (
          <OutletCard key={String(o.id)} outlet={o} editable={hasEditAccess} />
        ))}
      </div>
    </div>
  );
}
