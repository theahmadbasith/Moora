/** Meja disimpan sebagai teks "Area - Meja". Data lama hanya berisi nama meja. */
interface HasTables {
  tables?: string[];
  tableAreas?: string[];
}

const list = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.filter((t): t is string => typeof t === 'string' && !!t.trim())
    : [];

/** Meja milik outlet. Outlet yang belum mengatur mejanya memakai daftar toko. */
export const outletTables = (
  outlet?: HasTables | null,
  store?: HasTables | null,
): string[] =>
  Array.isArray(outlet?.tables) ? list(outlet.tables) : list(store?.tables);

export const DEFAULT_AREA = 'Lantai 1';
export const TAKEAWAY = 'Bawa Pulang';

export function parseTable(table: string): { area: string; name: string } {
  const at = table.indexOf(' - ');
  return at < 0
    ? { area: DEFAULT_AREA, name: table.trim() }
    : { area: table.slice(0, at).trim(), name: table.slice(at + 3).trim() };
}

export const joinTable = (area: string, name: string) =>
  `${area.trim()} - ${name.trim()}`;
export const tableLabel = (table: string) => {
  const { name } = parseTable(table);
  return /^\d+$/.test(name) ? `Meja ${name}` : name;
};

export function tableAreas(tables: string[], saved?: string[]): string[] {
  const areas = [...list(saved), ...tables.map((t) => parseTable(t).area)];
  return [...new Set(areas.length ? areas : [DEFAULT_AREA])];
}

export const cleanTableName = (name: string): string =>
  name
    .replace(/^\s*meja\s+/i, '')
    .replace(/\s+-\s+/g, ' ')
    .trim()
    .slice(0, 40);

/** Batas sekali tambah, supaya salah ketik "1-1000" tidak membuat ribuan meja. */
export const MAX_NEW_TABLES = 60;

/**
 * Membaca isian meja menjadi daftar nama. "1-5, VIP" menjadi 1, 2, 3, 4, 5, dan VIP.
 * Awalan pada rentang ikut dipakai: "A1-A3" menjadi A1, A2, A3.
 */
export function tableNames(text: string): string[] {
  const names: string[] = [];
  for (const part of text.split(',')) {
    const range = part
      .trim()
      .match(
        /^(?:meja\s+)?([a-z]{0,6}\s?)(\d{1,4})\s*-\s*([a-z]{0,6}\s?)(\d{1,4})$/i,
      );
    const samePrefix =
      range &&
      (!range[3].trim() ||
        range[3].trim().toLowerCase() === range[1].trim().toLowerCase());
    if (range && samePrefix && Number(range[4]) >= Number(range[2])) {
      for (
        let number = Number(range[2]);
        number <= Number(range[4]) && names.length <= MAX_NEW_TABLES;
        number++
      )
        names.push(`${range[1]}${number}`.trim());
    } else if (cleanTableName(part)) names.push(cleanTableName(part));
  }
  return [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];
}

/** Alamat yang dibuka pelanggan saat memindai QR meja. */
export function selfOrderUrl(
  base: string | undefined,
  outletId: string,
  table?: string | null,
): string {
  let root = (
    base ||
    import.meta.env.VITE_SELF_ORDER_URL ||
    'https://self-moora.vercel.app'
  ).trim();
  if (!/^https?:\/\//i.test(root)) root = `https://${root}`;
  const url = new URL(root);
  url.searchParams.set('outlet', outletId);
  if (table && table !== TAKEAWAY) url.searchParams.set('table', table);
  return url.toString();
}
