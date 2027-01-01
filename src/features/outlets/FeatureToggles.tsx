import { ChefHat, Smartphone } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

export interface OutletFeatures { kitchenEnabled: boolean; selfOrderEnabled: boolean }

const ITEMS = [
  { key: 'kitchenEnabled', icon: ChefHat, label: 'Dapur', note: 'Menu Dapur, tiket dapur, dan peran akun Dapur tersedia di outlet ini.' },
  { key: 'selfOrderEnabled', icon: Smartphone, label: 'Self Order', note: 'Menu Self Order muncul dan pelanggan bisa memesan lewat QR meja.' },
] as const;

export default function FeatureToggles({ value, onChange, disabled }: { value: OutletFeatures; onChange: (patch: Partial<OutletFeatures>) => void; disabled?: boolean }) {
  return (
    <>
      {ITEMS.map(({ key, icon: Icon, label, note }) => (
        <label key={key} className="sm:col-span-2 flex items-center gap-3 rounded-xl border p-3.5 text-sm">
          <Icon className="size-5 shrink-0 text-primary" />
          <span className="flex-1"><b className="block">{label}</b><span className="text-muted-foreground">{note}</span></span>
          <Switch checked={value[key]} disabled={disabled} onCheckedChange={on => onChange({ [key]: on })} />
        </label>
      ))}
    </>
  );
}
