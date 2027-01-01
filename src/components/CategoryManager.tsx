import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChefHat,
  GripVertical,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, SwitchRow } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/surface';
import type { CategoryLike } from '@/domain/categories';
import { dbDelete, dbInsert, dbUpdate } from '@/hooks/db-hooks';
import { HANDLE, TARGET, useDragOrder } from '@/hooks/use-drag-order';
import { cn } from '@/lib/utils';

const COLORS = [
  '#FBBF24',
  '#F97316',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#3B82F6',
  '#10B981',
];
const ICONS = [
  '☕',
  '🧋',
  '🥤',
  '🍵',
  '🧃',
  '🥛',
  '🍺',
  '🍜',
  '🍚',
  '🍛',
  '🍝',
  '🍕',
  '🍔',
  '🍟',
  '🍗',
  '🥩',
  '🐟',
  '🥗',
  '🥪',
  '🍞',
  '🍰',
  '🍩',
  '🍪',
  '🍨',
  '💡',
  '🏠',
  '🚚',
  '🧰',
  '📦',
  '🍽️',
  '📱',
  '🛒',
];

interface Props {
  table: 'categories' | 'expenseCategories';
  title: string;
  note: string;
  categories: CategoryLike[];
  /** Tampilkan pilihan dimasak di dapur. */
  kitchen?: boolean;
  onClose: () => void;
}
type Draft = Omit<CategoryLike, 'order'>;

/** Daftar kategori yang bisa diurutkan, ditambah, diubah, dan dihapus dari satu jendela. */
export default function CategoryManager({
  table,
  title,
  note,
  categories,
  kitchen,
  onClose,
}: Props) {
  const [form, setForm] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<CategoryLike | null>(null);

  const move = (from: number, to: number) => {
    const next = [...categories];
    next.splice(to, 0, ...next.splice(from, 1));
    Promise.all(
      next.map((category, order) =>
        category.order === order
          ? null
          : dbUpdate(table, category.id!, { order }),
      ),
    ).catch((error: Error) =>
      toast.error(error.message || 'Urutan kategori gagal disimpan.'),
    );
  };
  const drag = useDragOrder(move);
  const save = async (draft: Draft) => {
    const data = {
      name: draft.name.trim(),
      icon: draft.icon,
      color: draft.color,
      ...(kitchen && { needsKitchen: draft.needsKitchen !== false }),
    };
    try {
      await (draft.id
        ? dbUpdate(table, draft.id, data)
        : dbInsert(table, {
            ...data,
            order: categories.length,
            createdAt: new Date().toISOString(),
          }));
      setForm(null);
    } catch (error) {
      toast.error((error as Error).message || 'Kategori gagal disimpan.');
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open) return;
        if (form) setForm(null);
        else onClose();
      }}
    >
      <DialogContent className="flex max-w-lg flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>
            {form ? (form.id ? 'Ubah kategori' : 'Kategori baru') : title}
          </DialogTitle>
          <DialogDescription>{note}</DialogDescription>
        </DialogHeader>
        {form ? (
          <CategoryForm
            draft={form}
            kitchen={kitchen}
            onSave={save}
            onBack={() => setForm(null)}
          />
        ) : (
          <>
            {!categories.length ? (
              <EmptyState icon={Tags} title="Belum ada kategori" />
            ) : (
              <ul className="min-h-0 divide-y overflow-y-auto rounded-xl border">
                {categories.map((category, index) => (
                  <li
                    key={String(category.id)}
                    {...drag.item(index)}
                    className={cn(
                      'flex items-center gap-1 bg-card py-1.5 pl-1.5 pr-1',
                      TARGET,
                    )}
                  >
                    <span {...drag.handle(index)} className={HANDLE}>
                      <GripVertical className="size-5" />
                    </span>
                    <span
                      aria-hidden="true"
                      className="mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-lg"
                      style={{ background: `${category.color}22` }}
                    >
                      {category.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {category.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 max-sm:hidden"
                      aria-label={`Naikkan ${category.name}`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 max-sm:hidden"
                      aria-label={`Turunkan ${category.name}`}
                      disabled={index === categories.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Ubah ${category.name}`}
                      onClick={() => setForm(category)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 text-destructive hover:text-destructive"
                      aria-label={`Hapus ${category.name}`}
                      onClick={() => setRemoving(category)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              className="h-12"
              onClick={() =>
                setForm({ name: '', icon: ICONS[0], color: COLORS[5] })
              }
            >
              <Plus />
              Tambah kategori
            </Button>
          </>
        )}
        {removing && (
          <ConfirmDialog
            title={`Hapus kategori ${removing.name}?`}
            note={
              table === 'categories'
                ? 'Produknya tidak ikut terhapus, hanya menjadi tanpa kategori.'
                : 'Pengeluaran lama tetap tersimpan dan masuk ke Lainnya.'
            }
            onConfirm={() => dbDelete(table, removing.id!)}
            onClose={() => setRemoving(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({
  draft,
  kitchen,
  onSave,
  onBack,
}: {
  draft: Draft;
  kitchen?: boolean;
  onSave: (draft: Draft) => Promise<void>;
  onBack: () => void;
}) {
  const [form, setForm] = useState(draft);
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<Draft>) => setForm({ ...form, ...part });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave(form);
    setSaving(false);
  };
  const ownColor = !COLORS.includes(form.color);
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="flex min-h-0 flex-1 flex-col gap-4"
    >
      <div className="-mx-1 min-h-0 space-y-4 overflow-y-auto px-1">
        <div className="flex items-end gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-xl text-2xl"
            style={{ background: `${form.color}22` }}
          >
            {form.icon}
          </span>
          <Field label="Nama" htmlFor="kategori-nama" className="flex-1">
            <Input
              id="kategori-nama"
              required
              maxLength={40}
              className="h-12"
              value={form.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Gambar">
          <div
            role="radiogroup"
            aria-label="Gambar"
            className="grid grid-cols-8 gap-1.5"
          >
            {ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                role="radio"
                aria-label={icon}
                aria-checked={form.icon === icon}
                onClick={() => set({ icon })}
                className={cn(
                  'grid aspect-square place-items-center rounded-lg border text-xl transition-colors',
                  form.icon === icon
                    ? 'border-primary bg-primary/10 ring-1 ring-primary'
                    : 'hover:bg-accent',
                )}
              >
                {icon}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Warna">
          <div
            role="group"
            aria-label="Warna"
            className="grid grid-cols-8 items-center gap-1.5"
          >
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Warna ${color}`}
                aria-pressed={form.color === color}
                onClick={() => set({ color })}
                className={cn(
                  'aspect-square rounded-lg',
                  form.color === color &&
                    'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                )}
                style={{ background: color }}
              />
            ))}
            <span
              className={cn(
                'grid place-items-center rounded-lg',
                ownColor &&
                  'ring-2 ring-foreground ring-offset-2 ring-offset-background',
              )}
            >
              <ColorPicker
                label="Warna lain"
                compact
                value={form.color}
                onChange={(color) => set({ color })}
              />
            </span>
          </div>
        </Field>
        {kitchen && (
          <SwitchRow
            label="Disiapkan di dapur"
            note="Matikan untuk barang yang langsung diserahkan, misalnya air kemasan."
            icon={<ChefHat />}
            checked={form.needsKitchen !== false}
            onChange={(needsKitchen) => set({ needsKitchen })}
          />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-12"
          onClick={onBack}
        >
          Kembali
        </Button>
        <Button type="submit" className="h-12" disabled={saving}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
