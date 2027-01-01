import { nextSku } from './product';

export const UNITS = [
  'pcs',
  'porsi',
  'cup',
  'botol',
  'bungkus',
  'kg',
  'gram',
  'liter',
  'ml',
];
export const COLUMNS = [
  'Nama Produk',
  'Kategori',
  'Harga Jual',
  'HPP',
  'Stok',
  'Satuan',
  'Barcode',
  'SKU',
];

interface Known {
  id?: string | number;
  name: string;
  sku?: string;
  barcode?: string | null;
}
interface Named {
  id?: string | number;
  name: string;
}
export interface ImportRow {
  line: number;
  id?: string | number;
  name: string;
  data: Record<string, unknown>;
  stock?: number;
}
export interface ImportPlan {
  rows: ImportRow[];
  problems: string[];
}

/** Angka dari Excel, atau tulisan seperti "Rp 15.000" dan "15.000,50". Null bila tidak terbaca. */
export function readNumber(raw: unknown): number | null {
  if (typeof raw === 'number')
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  const text = String(raw ?? '').replace(/rp\.?|\s/gi, '');
  if (!text) return 0;
  if (
    !/^\d+$|^\d{1,3}([.,]\d{3})+$|^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(text)
  )
    return null;
  const decimal = /,\d{1,2}$/.test(text);
  return Number(
    decimal
      ? text.replace(/\./g, '').replace(',', '.')
      : text.replace(/[.,]/g, ''),
  );
}

/** Membaca tabel produk tanpa menyimpan apa pun. Baris yang salah dilewati dan disebut alasannya. */
export function planImport(
  table: unknown[][],
  categories: Named[],
  products: Known[],
): ImportPlan {
  const header = (table[0] ?? []).map((h) => String(h).trim().toLowerCase());
  const column = (...names: string[]) =>
    header.findIndex((h) => names.includes(h));
  const at = {
    name: column('nama produk', 'nama'),
    category: column('kategori', 'id kategori'),
    price: column('harga jual', 'harga'),
    hpp: column('hpp', 'harga modal'),
    stock: column('stok', 'stok awal'),
    unit: column('satuan'),
    barcode: column('barcode'),
    sku: column('sku'),
  };
  if (at.name < 0 || at.price < 0)
    return {
      rows: [],
      problems: [
        'Kolom Nama Produk dan Harga Jual tidak ada. Pakai berkas contoh dari halaman ini.',
      ],
    };

  const rows: ImportRow[] = [],
    problems: string[] = [];
  const skus = products.map((p) => p.sku),
    used = new Set<string>();
  table.slice(1).forEach((cells, i) => {
    const text = (n: number) => (n < 0 ? '' : String(cells[n] ?? '').trim());
    const line = i + 2,
      name = text(at.name);
    if (!cells.some((c) => String(c ?? '').trim())) return;
    const skip = (why: string) => {
      problems.push(`Baris ${line}${name ? ` (${name})` : ''}: ${why}`);
    };
    if (!name) return skip('nama produk kosong.');
    const price = readNumber(cells[at.price]),
      hpp = at.hpp < 0 ? 0 : readNumber(cells[at.hpp]),
      stock = at.stock < 0 ? 0 : readNumber(cells[at.stock]);
    if (!price) return skip(`harga jual "${text(at.price)}" tidak terbaca.`);
    if (price < 100)
      return skip(
        `harga jual ${price} terlalu kecil. Tulis tanpa titik, misalnya 12000.`,
      );
    if (hpp === null) return skip(`HPP "${text(at.hpp)}" tidak terbaca.`);
    if (stock === null) return skip(`stok "${text(at.stock)}" tidak terbaca.`);
    const wanted = text(at.category).toLowerCase();
    const category = categories.find(
      (c) => c.name.trim().toLowerCase() === wanted || String(c.id) === wanted,
    );
    if (wanted && !category)
      return skip(
        `kategori "${text(at.category)}" belum ada. Buat dulu di menu Produk.`,
      );
    const unit = text(at.unit).toLowerCase();
    if (unit && !UNITS.includes(unit))
      return skip(
        `satuan "${unit}" tidak dikenal. Pilihan: ${UNITS.join(', ')}.`,
      );

    const sku = text(at.sku),
      barcode = text(at.barcode);
    const old = products.find((p) =>
      sku
        ? p.sku?.toLowerCase() === sku.toLowerCase()
        : p.name.trim().toLowerCase() === name.toLowerCase(),
    );
    const owner = barcode
      ? products.find((p) => p.barcode === barcode && p !== old)
      : undefined;
    if (owner) return skip(`barcode sudah dipakai ${owner.name}.`);
    if (!old && !category) return skip('kategori kosong.');
    const keys = [
      old ? `id:${old.id}` : `nama:${name.toLowerCase()}`,
      sku && `sku:${sku.toLowerCase()}`,
      barcode && `kode:${barcode}`,
    ].filter(Boolean);
    if (keys.some((k) => used.has(k)))
      return skip('produk, SKU, atau barcode ini sudah ada di baris lain.');
    keys.forEach((k) => used.add(k));

    const code = old?.sku || sku || nextSku(name, skus);
    if (!old) skus.push(code);
    rows.push({
      line,
      id: old?.id,
      name,
      ...(at.stock >= 0 && text(at.stock) ? { stock } : {}),
      data: {
        name,
        sku: code,
        price,
        ...(category ? { categoryId: category.id } : {}),
        ...(text(at.hpp) || !old ? { hpp } : {}),
        ...(unit || !old ? { unit: unit || 'pcs' } : {}),
        ...(barcode || !old ? { barcode: barcode || null } : {}),
      },
    });
  });
  if (!rows.length && !problems.length)
    problems.push('Berkas ini belum berisi produk.');
  return { rows, problems };
}
