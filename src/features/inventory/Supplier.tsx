import { useState } from 'react';
import {
  MapPin,
  Pencil,
  Phone,
  Plus,
  StickyNote,
  Trash2,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { Card, EmptyState } from '@/components/ui/surface';
import { Textarea } from '@/components/ui/textarea';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import { phoneKey } from '@/domain/customers';
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  useDbQuery,
  type Supplier,
} from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { openExternal } from '@/lib/native';

const BLANK: Supplier = { name: '', phone: '', address: '', notes: '' };

export default function Suppliers() {
  const edit = usePermissions().canEdit('suppliers');
  const all = useDbQuery<Supplier>('suppliers');
  const [text, setText] = useState('');
  const [form, setForm] = useState<Supplier | null>(null);
  const [remove, setRemove] = useState<Supplier | null>(null);
  const words = text.trim().toLowerCase();
  const list = all
    .filter(
      (supplier) =>
        !words ||
        [supplier.name, supplier.phone, supplier.address].some((value) =>
          value?.toLowerCase().includes(words),
        ),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <SearchField
          className="flex-1"
          label="Cari supplier"
          placeholder="Cari nama, nomor, atau alamat"
          value={text}
          onChange={setText}
        />
        {edit && (
          <Button
            className="h-12"
            aria-label="Tambah supplier"
            onClick={() => setForm(BLANK)}
          >
            <Plus />
            <span className="max-sm:hidden">Tambah supplier</span>
          </Button>
        )}
      </div>
      {!list.length ? (
        <EmptyState
          icon={Truck}
          title={all.length ? 'Supplier tidak ditemukan' : 'Belum ada supplier'}
          note={
            all.length
              ? 'Coba nama atau nomor lain.'
              : 'Supplier dipilih saat mencatat stok masuk.'
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((supplier) => (
            <li key={String(supplier.id)}>
              <Card className="flex h-full flex-col">
                <div className="flex-1 space-y-1.5 p-4">
                  <h2 className="font-semibold leading-snug">
                    {supplier.name}
                  </h2>
                  {supplier.phone && <Fact icon={Phone}>{supplier.phone}</Fact>}
                  {supplier.address && (
                    <Fact icon={MapPin}>{supplier.address}</Fact>
                  )}
                  {supplier.notes && (
                    <Fact icon={StickyNote}>{supplier.notes}</Fact>
                  )}
                </div>
                {(supplier.phone || edit) && (
                  <div className="flex border-t p-1.5">
                    {supplier.phone && (
                      <Button
                        variant="ghost"
                        className="h-11 text-primary"
                        aria-label={`WhatsApp ${supplier.name}`}
                        onClick={() =>
                          void openExternal(
                            `https://wa.me/${phoneKey(supplier.phone)}`,
                          )
                        }
                      >
                        <WhatsAppIcon brand />
                        WhatsApp
                      </Button>
                    )}
                    {edit && (
                      <span className="ml-auto flex">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-11"
                          aria-label={`Ubah ${supplier.name}`}
                          onClick={() => setForm(supplier)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-11 text-destructive hover:text-destructive"
                          aria-label={`Hapus ${supplier.name}`}
                          onClick={() => setRemove(supplier)}
                        >
                          <Trash2 />
                        </Button>
                      </span>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {form && <SupplierForm supplier={form} onClose={() => setForm(null)} />}
      {remove && (
        <ConfirmDialog
          title={`Hapus ${remove.name}?`}
          note="Catatan stok masuk yang lama tidak berubah."
          done="Supplier dihapus."
          onConfirm={() => dbDelete('suppliers', remove.id!)}
          onClose={() => setRemove(null)}
        />
      )}
    </div>
  );
}

const Fact = ({
  icon: Icon,
  children,
}: {
  icon: typeof Phone;
  children: React.ReactNode;
}) => (
  <p className="flex items-start gap-2 text-sm text-muted-foreground">
    <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
    <span className="min-w-0 break-words">{children}</span>
  </p>
);

function SupplierForm({
  supplier,
  onClose,
}: {
  supplier: Supplier;
  onClose: () => void;
}) {
  const [form, setForm] = useState(() => ({
    name: supplier.name,
    phone: supplier.phone ?? '',
    address: supplier.address ?? '',
    notes: supplier.notes ?? '',
  }));
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<typeof form>) => setForm({ ...form, ...part });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const data = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
    };
    setSaving(true);
    try {
      await (supplier.id
        ? dbUpdate('suppliers', supplier.id, data)
        : dbInsert('suppliers', {
            ...data,
            createdAt: new Date().toISOString(),
          }));
      toast.success('Supplier disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message || 'Supplier gagal disimpan.');
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>
            {supplier.id ? 'Ubah supplier' : 'Tambah supplier'}
          </DialogTitle>
          <DialogDescription>
            Dipilih saat mencatat stok masuk.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void save(event)} className="space-y-4">
          <Field label="Nama" htmlFor="supplier-nama">
            <Input
              id="supplier-nama"
              required
              maxLength={80}
              className="h-12"
              value={form.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
          <Field label="Nomor WhatsApp" htmlFor="supplier-telepon">
            <Input
              id="supplier-telepon"
              type="tel"
              maxLength={20}
              className="h-12"
              value={form.phone}
              onChange={(event) => set({ phone: event.target.value })}
            />
          </Field>
          <Field label="Alamat" htmlFor="supplier-alamat">
            <Textarea
              id="supplier-alamat"
              rows={2}
              value={form.address}
              onChange={(event) => set({ address: event.target.value })}
            />
          </Field>
          <Field label="Catatan" htmlFor="supplier-catatan">
            <Textarea
              id="supplier-catatan"
              rows={2}
              value={form.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          </Field>
          <Button type="submit" className="h-12 w-full" disabled={saving}>
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
