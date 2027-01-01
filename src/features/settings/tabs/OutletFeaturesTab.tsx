import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import FeatureToggles, { type OutletFeatures } from '@/features/outlets/FeatureToggles';
import { dbUpdate, useDbQuery, type Outlet } from '@/hooks/db-hooks';

export default function OutletFeaturesTab({ hasEditAccess }: { hasEditAccess: boolean }) {
  const outlets = useDbQuery<Outlet>('outlets');
  const [saving, setSaving] = useState<string | null>(null);
  const save = async (outlet: Outlet, patch: Partial<OutletFeatures>) => {
    setSaving(String(outlet.id));
    try {
      await dbUpdate('outlets', outlet.id!, patch);
      toast.success(`Fitur ${outlet.name} diperbarui.`);
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(null); }
  };
  if (!outlets.length) return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Belum ada outlet. Buat dulu di menu Merek & Outlet.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
        <p className="min-w-0 flex-1 text-muted-foreground">Fitur dinyalakan per outlet. Siapa saja yang boleh memakainya diatur di akun masing-masing.</p>
        <Button asChild variant="outline" className="h-11"><Link to="/admin/accounts">Atur hak akses akun</Link></Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {outlets.map(o => (
          <section key={String(o.id)} className="space-y-3 rounded-xl border bg-card p-4">
            <h3 className="font-semibold">{o.name}{o.isActive === false && <span className="font-normal text-muted-foreground"> (nonaktif)</span>}</h3>
            <FeatureToggles value={{ kitchenEnabled: o.kitchenEnabled === true, selfOrderEnabled: o.selfOrderEnabled === true }} disabled={!hasEditAccess || saving === String(o.id)} onChange={patch => void save(o, patch)} />
          </section>
        ))}
      </div>
    </div>
  );
}
