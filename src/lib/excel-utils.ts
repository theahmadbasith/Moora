import { COLUMNS, UNITS } from '@/domain/product-import';
import { saveFile } from './native';

/** Berkas contoh. Isinya boleh langsung diganti dengan daftar produk toko. */
export async function saveProductTemplate(
  categories: string[],
): Promise<boolean> {
  const XLSX = await import('xlsx-js-style');
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([COLUMNS]);
  COLUMNS.forEach((_, c) => {
    sheet[XLSX.utils.encode_cell({ r: 0, c })].s = {
      font: { bold: true, color: { rgb: 'FFFFFFFF' } },
      fill: { patternType: 'solid', fgColor: { rgb: 'FF1D4ED8' } },
    };
  });
  sheet['!cols'] = [28, 18, 14, 14, 8, 10, 18, 14].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(book, sheet, 'Produk');
  const guide = XLSX.utils.aoa_to_sheet([
    ['Kolom', 'Cara mengisi', 'Contoh'],
    [
      'Nama Produk',
      'Wajib. Nama yang sudah ada di aplikasi akan diperbarui.',
      'Es Teh Manis',
    ],
    [
      'Kategori',
      `Wajib untuk produk baru. Yang tersedia: ${categories.join(', ') || 'belum ada, buat dulu di menu Produk'}.`,
      categories[0] ?? 'Minuman',
    ],
    ['Harga Jual', 'Wajib.', 5000],
    ['HPP', 'Harga modal. Boleh kosong.', 2000],
    ['Stok', 'Stok awal. Stok produk yang sudah ada tidak diubah.', 100],
    ['Satuan', `Kosong berarti pcs. Pilihan: ${UNITS.join(', ')}.`, 'cup'],
    ['Barcode', 'Boleh kosong.', '8991234567890'],
    ['SKU', 'Kosong berarti dibuat otomatis.', 'ETM0001'],
  ]);
  guide['!cols'] = [16, 70, 18].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(book, guide, 'Cara mengisi');
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  return saveFile(
    'contoh-produk-moora.xlsx',
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
}

export async function readTable(file: File): Promise<unknown[][]> {
  const XLSX = await import('xlsx-js-style');
  const book = XLSX.read(await file.arrayBuffer(), {
    type: 'array',
    raw: true,
  }); // raw: "12.000" di CSV tidak ditebak menjadi 12.
  return XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], {
    header: 1,
    defval: '',
    blankrows: true,
  });
}
