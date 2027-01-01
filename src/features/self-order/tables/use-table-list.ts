import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  cleanTableName,
  joinTable,
  MAX_NEW_TABLES,
  outletTables,
  parseTable,
  tableAreas,
  tableLabel,
  tableNames,
} from '@/domain/tables';
import { dbUpdate, type Outlet, type StoreSettings } from '@/hooks/db-hooks';

const same = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Daftar area dan meja outlet beserta semua perubahannya. */
export function useTableList(
  outlet: Outlet | undefined,
  store: StoreSettings | undefined,
) {
  const tables = useMemo(() => outletTables(outlet, store), [outlet, store]);
  const areas = useMemo(
    () => tableAreas(tables, outlet?.tableAreas),
    [tables, outlet],
  );
  const [saving, setSaving] = useState(false);
  const inArea = (area: string): string[] =>
    tables.filter((table) => parseTable(table).area === area);

  const save = async (
    next: { tables?: string[]; tableAreas?: string[] },
    message: string,
  ): Promise<boolean> => {
    setSaving(true);
    try {
      // Daftar lengkap ikut disimpan supaya outlet lepas dari daftar meja toko yang lama.
      await dbUpdate('outlets', outlet!.id!, {
        tables: next.tables ?? tables,
        tableAreas: next.tableAreas ?? areas,
      });
      toast.success(message);
      return true;
    } catch (error) {
      toast.error((error as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const refuse = (message: string): false => {
    toast.error(message);
    return false;
  };

  const addArea = async (text: string): Promise<boolean> => {
    const name = cleanTableName(text);
    if (!name) return refuse('Isi nama areanya.');
    if (areas.some((area) => same(area, name)))
      return refuse(`Area ${name} sudah ada.`);
    return save({ tableAreas: [...areas, name] }, `Area ${name} ditambahkan.`);
  };

  /** Mengembalikan meja pertama yang ditambahkan, atau null bila tidak ada yang baru. */
  const addTables = async (
    area: string,
    text: string,
  ): Promise<string | null> => {
    const names = tableNames(text);
    if (names.length > MAX_NEW_TABLES) {
      refuse(`Paling banyak ${MAX_NEW_TABLES} meja sekali tambah.`);
      return null;
    }
    const taken = new Set(
      inArea(area).map((table) => parseTable(table).name.toLowerCase()),
    );
    const fresh = names
      .filter((name) => !taken.has(name.toLowerCase()))
      .map((name) => joinTable(area, name));
    if (!fresh.length) {
      refuse(
        names.length
          ? `Meja itu sudah ada di ${area}.`
          : 'Isi nomor atau nama mejanya.',
      );
      return null;
    }
    const skipped = names.length - fresh.length;
    const message =
      fresh.length === 1
        ? `${tableLabel(fresh[0])} ditambahkan.`
        : `${fresh.length} meja ditambahkan.`;
    return (await save(
      { tables: [...tables, ...fresh] },
      skipped ? `${message} ${skipped} sudah ada sebelumnya.` : message,
    ))
      ? fresh[0]
      : null;
  };

  const renameArea = async (from: string, text: string): Promise<boolean> => {
    const name = cleanTableName(text);
    if (!name) return refuse('Nama tidak boleh kosong.');
    if (areas.some((area) => area !== from && same(area, name)))
      return refuse(`Area ${name} sudah ada.`);
    const moved = tables.map((table) =>
      parseTable(table).area === from
        ? joinTable(name, parseTable(table).name)
        : table,
    );
    return save(
      {
        tableAreas: areas.map((area) => (area === from ? name : area)),
        tables: moved,
      },
      'Nama area diperbarui. Cetak ulang QR mejanya.',
    );
  };

  /** Mengembalikan nama meja yang baru. */
  const renameTable = async (
    from: string,
    area: string,
    text: string,
  ): Promise<string | null> => {
    const name = cleanTableName(text);
    if (!name) {
      refuse('Nama tidak boleh kosong.');
      return null;
    }
    const next = joinTable(area, name);
    if (tables.some((table) => table !== from && same(table, next))) {
      refuse(`Meja ${name} sudah ada di ${area}.`);
      return null;
    }
    return (await save(
      { tables: tables.map((table) => (table === from ? next : table)) },
      'Meja diperbarui. Cetak ulang QR-nya.',
    ))
      ? next
      : null;
  };

  const removeTable = (table: string) =>
    save(
      { tables: tables.filter((item) => item !== table) },
      `${tableLabel(table)} dihapus.`,
    );
  const removeArea = (area: string) =>
    save(
      { tableAreas: areas.filter((item) => item !== area) },
      `Area ${area} dihapus.`,
    );

  return {
    tables,
    areas,
    inArea,
    saving,
    addArea,
    addTables,
    renameArea,
    renameTable,
    removeTable,
    removeArea,
  };
}
export type TableList = ReturnType<typeof useTableList>;
