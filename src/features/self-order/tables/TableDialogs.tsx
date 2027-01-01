import { useState } from 'react';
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
import { SelectBox } from '@/components/ui/select-box';
import { MAX_NEW_TABLES, parseTable, tableNames } from '@/domain/tables';
import type { TableList } from './use-table-list';

export type Editing =
  | { kind: 'tambah-meja'; area: string }
  | { kind: 'tambah-area' }
  | { kind: 'ubah-area'; area: string }
  | { kind: 'ubah-meja'; table: string };

interface Props {
  editing: Editing;
  list: TableList;
  /** Dipanggil dengan meja yang perlu ditampilkan setelah disimpan. */
  onDone: (table?: string) => void;
  onClose: () => void;
}

const TITLES: Record<Editing['kind'], string> = {
  'tambah-meja': 'Tambah meja',
  'tambah-area': 'Tambah area',
  'ubah-area': 'Ubah area',
  'ubah-meja': 'Ubah meja',
};

/** Satu jendela untuk menambah dan mengubah area maupun meja. */
export default function TableDialog({ editing, list, onDone, onClose }: Props) {
  const ofTable =
    editing.kind === 'ubah-meja' ? parseTable(editing.table) : null;
  const forTable =
    editing.kind === 'tambah-meja' || editing.kind === 'ubah-meja';
  const [name, setName] = useState(() =>
    ofTable ? ofTable.name : editing.kind === 'ubah-area' ? editing.area : '',
  );
  const [area, setArea] = useState(() =>
    ofTable ? ofTable.area : editing.kind === 'tambah-meja' ? editing.area : '',
  );
  const names = editing.kind === 'tambah-meja' ? tableNames(name) : [];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (editing.kind === 'tambah-meja') {
      const first = await list.addTables(area, name);
      if (first) onDone(first);
    } else if (editing.kind === 'ubah-meja') {
      const next = await list.renameTable(editing.table, area, name);
      if (next) onDone(next);
    } else if (
      await (editing.kind === 'tambah-area'
        ? list.addArea(name)
        : list.renameArea(editing.area, name))
    )
      onDone();
  };

  const preview =
    names.length > MAX_NEW_TABLES
      ? `Paling banyak ${MAX_NEW_TABLES} meja sekali tambah.`
      : names.length > 1
        ? `${names.length} meja akan dibuat, ${names[0]} sampai ${names[names.length - 1]}.`
        : 'Beberapa meja sekaligus: tulis 1-10, atau pisahkan dengan koma.';
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>{TITLES[editing.kind]}</DialogTitle>
          <DialogDescription>
            {editing.kind.startsWith('ubah')
              ? 'QR yang sudah dicetak perlu dicetak ulang setelah namanya berubah.'
              : forTable
                ? 'Setiap meja mendapat QR sendiri.'
                : 'Misalnya Lantai 2, Teras, atau Ruang VIP.'}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          {forTable && list.areas.length > 1 && (
            <Field label="Area">
              <SelectBox
                label="Area"
                value={area}
                onChange={setArea}
                options={list.areas.map((item) => ({
                  value: item,
                  label: item,
                }))}
              />
            </Field>
          )}
          <Field
            label={forTable ? 'Nomor atau nama meja' : 'Nama area'}
            htmlFor="nama-meja"
            note={editing.kind === 'tambah-meja' ? preview : undefined}
          >
            <Input
              id="nama-meja"
              className="h-12"
              autoComplete="off"
              maxLength={80}
              placeholder={editing.kind === 'tambah-meja' ? '1-10' : ''}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button
            type="submit"
            className="h-12 w-full"
            disabled={!name.trim() || list.saving}
          >
            Simpan
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
