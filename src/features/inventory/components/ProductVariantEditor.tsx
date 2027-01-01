import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectBox } from '@/components/ui/select-box';
import type { ProductVariantGroup, ProductVariantOption } from '@/hooks/db-hooks';
import { digits } from '@/lib/money';

const swap = <T,>(list: T[], at: number, next: T) => list.map((x, i) => (i === at ? next : x));

export default function ProductVariantEditor({ variants, onChange }: { variants: ProductVariantGroup[]; onChange: (v: ProductVariantGroup[]) => void }) {
  const group = (at: number, part: Partial<ProductVariantGroup>) => onChange(swap(variants, at, { ...variants[at], ...part }));
  const option = (g: number, at: number, part: Partial<ProductVariantOption>) => group(g, { options: swap(variants[g].options, at, { ...variants[g].options[at], ...part }) });
  return (
    <section className="space-y-3">
      <div><h3>Varian</h3><p className="font-normal text-muted-foreground">Misalnya ukuran, tingkat gula, atau tambahan topping.</p></div>
      {variants.map((g, gi) => (
        <div key={gi} className="space-y-2 rounded-xl border p-3">
          <div className="flex gap-2"><Input aria-label={`Nama varian ${gi + 1}`} placeholder="Nama, misalnya Ukuran" className="h-11 text-base" value={g.name} onChange={e => group(gi, { name: e.target.value })} /><Button type="button" variant="ghost" className="size-11 shrink-0 p-0 text-destructive" aria-label={`Hapus varian ${g.name || gi + 1}`} onClick={() => onChange(variants.filter((_, i) => i !== gi))}><Trash2 /></Button></div>
          <div className="flex flex-wrap items-center gap-x-5"><SelectBox label={`Cara memilih ${g.name || gi + 1}`} value={g.type} onChange={value => group(gi, { type: value as ProductVariantGroup['type'] })} options={[{ value: 'single', label: 'Pilih satu' }, { value: 'multiple', label: 'Boleh beberapa' }]} /><label className="flex min-h-11 items-center gap-2 font-normal"><input type="checkbox" className="size-5 accent-primary" checked={g.required} onChange={e => group(gi, { required: e.target.checked })} />Wajib dipilih</label></div>
          {g.options.map((o, oi) => (
            <div key={oi} className="flex gap-2"><Input aria-label={`Pilihan ${oi + 1} ${g.name}`} placeholder="Pilihan, misalnya Besar" className="h-11 text-base" value={o.name} onChange={e => option(gi, oi, { name: e.target.value })} /><Input aria-label={`Tambahan harga ${o.name || oi + 1}`} inputMode="numeric" placeholder="+ Rp 0" className="h-11 w-32 shrink-0 text-base" value={o.price ? `+ Rp ${o.price.toLocaleString('id-ID')}` : ''} onChange={e => option(gi, oi, { price: digits(e.target.value) })} /><Button type="button" variant="ghost" className="size-11 shrink-0 p-0" aria-label={`Hapus pilihan ${o.name || oi + 1}`} onClick={() => group(gi, { options: g.options.filter((_, i) => i !== oi) })}><X /></Button></div>
          ))}
          <Button type="button" variant="outline" className="h-11" onClick={() => group(gi, { options: [...g.options, { name: '', price: 0 }] })}><Plus />Tambah pilihan</Button>
        </div>
      ))}
      <Button type="button" variant="outline" className="h-11 w-full border-dashed" onClick={() => onChange([...variants, { name: '', type: 'single', required: false, options: [{ name: '', price: 0 }] }])}><Plus />Tambah varian</Button>
    </section>
  );
}
