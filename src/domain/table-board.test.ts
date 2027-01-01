import { describe, expect, it } from 'vitest';
import { stayText, tableBoard } from './table-board';

const now = Date.parse('2026-03-01T10:00:00Z');
const bill = (id: string, tableNumber: string | null, minutes: number) => ({
  id,
  tableNumber,
  total: 30_000,
  paymentAmount: 10_000,
  date: new Date(now - minutes * 60_000).toISOString(),
});
const tables = ['Lantai 1 - 10', 'Lantai 1 - 2', 'Teras - VIP', '1'];

describe('papan meja', () => {
  it('mengelompokkan per area dan mengurutkan angka dengan benar', () => {
    const board = tableBoard(tables, [], now);
    expect(
      board.map((area) => [area.area, area.tables.map((cell) => cell.label)]),
    ).toEqual([
      ['Lantai 1', ['Meja 1', 'Meja 2', 'Meja 10']],
      ['Teras', ['VIP']],
    ]);
    expect(board[0].free).toBe(3);
  });
  it('menjumlahkan sisa tagihan dan menghitung dari bill paling lama', () => {
    const [area] = tableBoard(
      tables,
      [bill('b', 'Lantai 1 - 2', 5), bill('a', 'Lantai 1 - 2', 75)],
      now,
    );
    const cell = area.tables.find((entry) => entry.label === 'Meja 2')!;
    expect(cell.bills.map((entry) => entry.id)).toEqual(['a', 'b']);
    expect(cell).toMatchObject({ due: 40_000, minutes: 75 });
    expect(area.free).toBe(2);
  });
  it('bill tanpa meja dan meja yang sudah dihapus tidak mengganggu', () => {
    const board = tableBoard(
      tables,
      [bill('x', null, 1), bill('y', 'Gudang - 1', 1)],
      now,
    );
    expect(
      board.flatMap((area) => area.tables).every((c) => !c.bills.length),
    ).toBe(true);
  });
  it('area tersimpan yang belum punya meja tidak ditampilkan', () => {
    expect(tableBoard(['Teras - 1'], [], now, ['Taman', 'Teras'])).toHaveLength(
      1,
    );
  });
});

describe('lama terpakai', () => {
  it('dibaca sebagai jam dan menit', () => {
    expect([0, 12, 60, 95].map(stayText)).toEqual([
      'Baru saja',
      '12 menit',
      '1 jam',
      '1 jam 35 menit',
    ]);
  });
});
