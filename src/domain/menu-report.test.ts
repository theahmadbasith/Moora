import { describe, expect, it } from 'vitest';
import {
  boughtTogether,
  menuMix,
  menuReport,
  variantRanks,
} from './menu-report';
import type { ReportItem } from './report';

const item = (
  transactionId: string,
  productId: string,
  quantity: number,
  price: number,
  hpp: number,
): ReportItem => ({
  transactionId,
  productId,
  productName: productId.toUpperCase(),
  quantity,
  price,
  hpp,
  subtotal: price * quantity,
});
const menu = [
  { id: 'kopi', name: 'KOPI', price: 20_000, hpp: 5_000 },
  { id: 'teh', name: 'TEH', price: 5_000, hpp: 3_000 },
  { id: 'steak', name: 'STEAK', price: 90_000, hpp: 40_000 },
  { id: 'roti', name: 'ROTI', price: 6_000, hpp: 5_000 },
];

describe('kelompok menu', () => {
  const mix = menuMix(
    [
      item('1', 'kopi', 20, 20_000, 5_000),
      item('1', 'teh', 30, 5_000, 3_000),
      item('2', 'steak', 1, 90_000, 40_000),
      item('2', 'roti', 1, 6_000, 5_000),
    ],
    menu,
  );
  const group = (id: string) => mix.rows.find((row) => row.id === id)?.group;

  it('membagi menurut laris dan untung per porsi', () => {
    // Terjual 52 porsi dari 4 menu, jadi batas larisnya 70% dari 13.
    expect(mix.popular).toBeCloseTo(9.1);
    expect(group('kopi')).toBe('bintang');
    expect(group('teh')).toBe('laris');
    expect(group('steak')).toBe('peluang');
    expect(group('roti')).toBe('tinjau');
  });
  it('mengurutkan dari sumbangan untung terbesar', () => {
    expect(mix.rows.map((row) => row.id)).toEqual([
      'kopi',
      'teh',
      'steak',
      'roti',
    ]);
    expect(mix.rows[0]).toMatchObject({ profit: 300_000, unit: 15_000 });
  });
  it('menu yang belum terjual dinilai dari harganya dan tidak pernah disebut laris', () => {
    const fresh = menuMix([item('1', 'kopi', 1, 20_000, 5_000)], menu);
    const steak = fresh.rows.find((row) => row.id === 'steak')!;
    expect(steak).toMatchObject({
      quantity: 0,
      unit: 50_000,
      group: 'peluang',
    });
    expect(fresh.rows.find((row) => row.id === 'roti')?.group).toBe('tinjau');
  });
  it('tanpa penjualan sama sekali tidak menghasilkan angka rusak', () => {
    const empty = menuMix([], menu);
    expect(empty).toMatchObject({ popular: 0, profitable: 0 });
    expect(empty.rows.every((row) => row.quantity === 0)).toBe(true);
    expect(empty.rows.some((row) => row.group === 'bintang')).toBe(false);
    expect(menuMix([], []).rows).toEqual([]);
  });
  it('menu yang sudah dihapus dari katalog tetap dihitung', () => {
    const old = menuMix([item('1', 'lama', 2, 10_000, 4_000)], menu);
    expect(old.rows.find((row) => row.id === 'lama')).toMatchObject({
      name: 'LAMA',
      profit: 12_000,
    });
  });
});

describe('dibeli bersama', () => {
  it('menghitung pesanan, bukan jumlah porsi, dan melewatkan yang kebetulan', () => {
    const pairs = boughtTogether([
      item('1', 'kopi', 3, 1, 0),
      item('1', 'roti', 1, 1, 0),
      item('2', 'roti', 1, 1, 0),
      item('2', 'kopi', 1, 1, 0),
      item('3', 'kopi', 1, 1, 0),
      item('3', 'teh', 1, 1, 0),
      item('4', 'kopi', 1, 1, 0),
    ]);
    expect(pairs).toEqual([{ names: ['KOPI', 'ROTI'], count: 2, share: 50 }]);
  });
  it('menu yang sama di dua baris bukan pasangan', () => {
    const rows = ['1', '2'].flatMap((id) => [
      item(id, 'kopi', 1, 1, 0),
      item(id, 'kopi', 1, 1, 0),
    ]);
    expect(boughtTogether(rows)).toEqual([]);
  });
});

describe('varian', () => {
  it('dihitung per porsi dan tahan terhadap data lama', () => {
    const size = (optionName: string) => ({ groupName: 'Ukuran', optionName });
    expect(
      variantRanks([
        { ...item('1', 'kopi', 2, 1, 0), selectedVariants: [size('Besar')] },
        { ...item('2', 'kopi', 1, 1, 0), selectedVariants: [size('Kecil')] },
        { ...item('3', 'kopi', 1, 1, 0), selectedVariants: 'rusak' },
        item('4', 'kopi', 1, 1, 0),
      ]),
    ).toEqual([
      { name: 'Besar', group: 'Ukuran', count: 2 },
      { name: 'Kecil', group: 'Ukuran', count: 1 },
    ]);
  });
});

describe('laporan menu', () => {
  const head = { place: 'Pusat', from: '2026-03-01', to: '2026-03-01' };
  const sale = {
    total: 20_000,
    subtotal: 20_000,
    profit: 15_000,
    date: '2026-03-01T05:00:00Z',
  };
  const { doc } = menuReport(
    head,
    [
      { ...sale, id: '1', status: 'lunas' },
      { ...sale, id: '2', status: 'batal' },
      { ...sale, id: '3', status: 'lunas', date: '2026-03-09T05:00:00Z' },
    ],
    ['1', '2', '3'].map((id) => item(id, 'kopi', 1, 20_000, 5_000)),
    menu,
  );
  const fact = (label: string) =>
    doc.facts.find((entry) => entry.label === label)?.value;

  it('hanya menghitung pesanan lunas di periodenya', () => {
    expect(fact('Porsi terjual')).toBe(1);
    expect(fact('Untung dari menu')).toBe(15_000);
    expect(fact('Menu belum laku')).toBe(3);
  });
  it('setiap menu muncul tepat di satu kelompok', () => {
    const names = doc.tables
      .slice(0, 4)
      .flatMap((table) => table.rows.map((row) => row[0]));
    expect(names.sort()).toEqual(['KOPI', 'ROTI', 'STEAK', 'TEH']);
  });
});
