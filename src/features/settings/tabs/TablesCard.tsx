import { useState } from 'react';
import { Armchair, LayoutGrid, Pencil, Plus, X } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { optionsOf, SelectBox } from '@/components/ui/select-box';
import { SectionCard } from '@/components/ui/surface';
import { serviceMode } from '@/domain/service-mode';
import { tableLabel } from '@/domain/tables';
import TableDialog, {
  type Editing,
} from '@/features/self-order/tables/TableDialogs';
import { useTableList } from '@/features/self-order/tables/use-table-list';
import { useDbQuery, type Outlet, type StoreSettings } from '@/hooks/db-hooks';

/**
 * Meja outlet yang melayani dengan nomor meja. Kartu ini tetap ada walau self order mati,
 * karena kasir juga memakai nomor meja untuk menyimpan bill.
 */
export default function TablesCard({ settings }: { settings?: StoreSettings }) {
  const outlets = useDbQuery<Outlet>('outlets').filter(
    (outlet) => outlet.isActive !== false && serviceMode(outlet) === 'meja',
  );
  const [chosen, setChosen] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const outlet =
    outlets.find((item) => String(item.id) === chosen) ?? outlets[0];
  const list = useTableList(outlet, settings);

  if (!outlet) return null;
  return (
    <SectionCard
      title="Meja"
      note="Dipakai kasir saat pelanggan makan di tempat."
      icon={Armchair}
      bodyClassName="space-y-4"
    >
      {outlets.length > 1 && (
        <SelectBox
          label="Outlet"
          value={String(outlet.id)}
          onChange={setChosen}
          options={optionsOf(outlets)}
        />
      )}
      {list.areas.map((area) => (
        <div key={area} role="group" aria-label={area}>
          <div className="flex min-h-11 items-center">
            <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">
              {area}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={`Ubah area ${area}`}
              onClick={() => setEditing({ kind: 'ubah-area', area })}
            >
              <Pencil />
            </Button>
            {!list.inArea(area).length && list.areas.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Hapus area ${area}`}
                onClick={() => void list.removeArea(area)}
              >
                <X />
              </Button>
            )}
          </div>
          <ul className="flex flex-wrap gap-2">
            {list.inArea(area).map((table) => (
              <li
                key={table}
                className="flex h-11 max-w-full items-center rounded-xl border text-sm font-medium"
              >
                <button
                  type="button"
                  className="h-full truncate pl-3.5 pr-1"
                  onClick={() => setEditing({ kind: 'ubah-meja', table })}
                >
                  {tableLabel(table)}
                </button>
                <button
                  type="button"
                  aria-label={`Hapus ${tableLabel(table)}`}
                  className="grid h-full w-10 shrink-0 place-items-center text-muted-foreground hover:text-destructive"
                  onClick={() => setRemoving(table)}
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
            <li>
              <Button
                type="button"
                variant="outline"
                className="h-11 border-dashed text-primary"
                aria-label={`Tambah meja di ${area}`}
                onClick={() => setEditing({ kind: 'tambah-meja', area })}
              >
                <Plus />
                Meja
              </Button>
            </li>
          </ul>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full border-dashed"
        onClick={() => setEditing({ kind: 'tambah-area' })}
      >
        <LayoutGrid />
        Tambah area
      </Button>
      {editing && (
        <TableDialog
          editing={editing}
          list={list}
          onDone={() => setEditing(null)}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={`Hapus ${tableLabel(removing)}?`}
          note={
            outlet.selfOrderEnabled
              ? 'QR yang sudah dicetak untuk meja ini tidak bisa dipakai memesan lagi.'
              : 'Meja ini tidak bisa dipilih lagi di kasir.'
          }
          onConfirm={async () => {
            await list.removeTable(removing);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </SectionCard>
  );
}
