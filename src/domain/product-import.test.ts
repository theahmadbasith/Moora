import { describe, expect, it } from 'vitest';
import { planImport, readNumber } from './product-import';

const HEAD = [
  'Nama Produk',
  'Kategori',
  'Harga Jual',
  'HPP',
  'Stok',
  'Satuan',
  'Barcode',
  'SKU',
];
const categories = [{ id: 'c1', name: 'Minuman' }];
const products = [{ id: 'p1', name: 'Es Teh', sku: 'ET0001', barcode: '899' }];

describe('impor produk', () => {
  it('membaca harga dengan format rupiah', () => {
    expect(
      ['15.000', 'Rp 15.000', '1.250.000', '15,000', 15000, '7500,50', ''].map(
        readNumber,
      ),
    ).toEqual([15000, 15000, 1250000, 15000, 15000, 7500.5, 0]);
    expect(['lima ribu', '1.5', '-200', -5].map(readNumber)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
  it('memperbarui yang sudah ada dan menambah yang baru', () => {
    const { rows, problems } = planImport(
      [
        HEAD,
        ['es teh', '', '5.000'],
        ['Kopi Susu', 'minuman', 18000, 7000, 20, 'cup', '', ''],
        [],
      ],
      categories,
      products,
    );
    expect(problems).toEqual([]);
    expect(rows[0]).toEqual({
      line: 2,
      id: 'p1',
      name: 'es teh',
      data: { name: 'es teh', sku: 'ET0001', price: 5000 },
    });
    expect(rows[1]).toMatchObject({
      id: undefined,
      stock: 20,
      data: {
        sku: 'KS0001',
        categoryId: 'c1',
        price: 18000,
        hpp: 7000,
        unit: 'cup',
        barcode: null,
      },
    });
  });
  it('melewati baris salah dengan alasan', () => {
    const { rows, problems } = planImport(
      [
        HEAD,
        ['A', 'Minuman', 'mahal'],
        ['E', 'Minuman', 12],
        ['B', 'Roti', 1000],
        ['', 'Minuman', 1000],
        ['C', 'Minuman', 1000, '', '', '', '899'],
        ['D', 'Minuman', 1000],
        ['d', 'Minuman', 2000],
      ],
      categories,
      products,
    );
    expect(rows.map((r) => r.name)).toEqual(['D']);
    expect(problems).toHaveLength(6);
  });
  it('menolak berkas dengan kolom lain', () =>
    expect(
      planImport([['Tanggal', 'Total']], categories, products).problems,
    ).toHaveLength(1));
});
