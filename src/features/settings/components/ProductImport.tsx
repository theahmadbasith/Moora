import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { CheckRow } from '@/components/ui/check-row';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { sellAtOutlets, useStock } from '@/data/stock';
import type { ImportPlan } from '@/domain/product-import';
import { dbWriteMany, useDbQuery, type Brand } from '@/hooks/db-hooks';
import { rp } from '@/lib/money';

/** Hasil baca berkas diperlihatkan dulu. Tidak ada yang tersimpan sebelum tombol simpan ditekan. */
export default function ProductImport({
  plan: { rows, problems },
  onClose,
}: {
  plan: ImportPlan;
  onClose: () => void;
}) {
  const { outlets, rows: menus } = useStock();
  const brands = useDbQuery<Brand>('brands');
  const fresh = rows.filter((r) => !r.id);
  const ownMenu = new Set(menus.map((m) => String(m.outletId)));
  const places = fresh.length
    ? outlets.filter((o) => ownMenu.has(String(o.id)))
    : [];
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const brandId = brands.length === 1 ? brands[0].id : null;
      const added = fresh.map((r) => ({ ...r, id: crypto.randomUUID() }));
      await dbWriteMany('products', [
        ...rows
          .filter((r) => r.id)
          .map((r) => ({ id: r.id, data: { ...r.data, updatedAt: now } })),
        ...added.map((r) => ({
          id: r.id,
          create: true,
          data: {
            ...r.data,
            brandId,
            trackStock: true,
            stock: r.stock ?? 0,
            variants: [],
            photo: null,
            createdAt: now,
            updatedAt: now,
          },
        })),
      ]);
      const sold = places
        .map((o) => String(o.id))
        .filter((id) => !skipped.includes(id));
      for (const r of added) await sellAtOutlets(r.id, sold, r.stock ?? 0);
      toast.success(`${rows.length} produk disimpan.`);
      onClose();
    } catch (e) {
      toast.error((e as Error).message || 'Produk gagal disimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(on) => !on && !busy && onClose()}>
      <DialogContent className="flex max-w-2xl flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>Periksa sebelum disimpan</DialogTitle>
          <DialogDescription>
            {fresh.length} produk baru, {rows.length - fresh.length} diperbarui,{' '}
            {problems.length} baris dilewati.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 text-sm">
          {problems.length > 0 && (
            <ul
              aria-label="Baris dilewati"
              className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5"
            >
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {places.length > 0 && (
            <fieldset className="rounded-xl border p-3.5">
              <legend className="px-1 font-medium">
                Produk baru dijual di
              </legend>
              {places.map((o) => {
                const id = String(o.id);
                return (
                  <CheckRow
                    key={id}
                    className="px-0"
                    checked={!skipped.includes(id)}
                    onChange={(on) =>
                      setSkipped((was) =>
                        on ? was.filter((s) => s !== id) : [...was, id],
                      )
                    }
                  >
                    {o.name}
                  </CheckRow>
                );
              })}
              <p className="text-muted-foreground">
                Stok awal di berkas dicatat untuk tiap outlet yang dipilih.
              </p>
            </fieldset>
          )}
          {rows.length > 0 && (
            <ul className="divide-y rounded-xl border">
              {rows.map((r) => (
                <li
                  key={r.line}
                  className="flex items-center gap-3 px-3.5 py-2.5"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {r.name}
                  </span>
                  <span className="text-muted-foreground">
                    {r.id ? 'Diperbarui' : 'Baru'}
                  </span>
                  <span className="w-28 text-right tabular-nums">
                    {rp(r.data.price as number)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            className="h-12"
            disabled={busy}
            onClick={onClose}
          >
            Batal
          </Button>
          {rows.length > 0 && (
            <Button
              className="h-12"
              disabled={busy}
              onClick={() => void save()}
            >
              {busy && <Loader2 className="animate-spin" />}Simpan {rows.length}{' '}
              produk
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
