import { expect, it } from 'vitest';
import { MAX_NEW_TABLES, tableNames } from './tables';

it('rentang dan nama meja dibaca sekaligus', () => {
  expect(tableNames('1-3, VIP')).toEqual(['1', '2', '3', 'VIP']);
  expect(tableNames('Meja 7')).toEqual(['7']);
  expect(tableNames('A1-A3')).toEqual(['A1', 'A2', 'A3']);
  expect(tableNames('a1 - 2')).toEqual(['a1', 'a2']);
});
it('isian ganda, kosong, dan rentang terbalik tidak membuat meja palsu', () => {
  expect(tableNames('1, 1, , 2')).toEqual(['1', '2']);
  expect(tableNames('5-2')).toEqual(['5-2']);
  expect(tableNames('A1-B3')).toEqual(['A1-B3']);
  expect(tableNames('  ')).toEqual([]);
});
it('rentang yang terlalu panjang berhenti tepat di atas batas supaya bisa ditolak', () => {
  expect(tableNames('1-9999')).toHaveLength(MAX_NEW_TABLES + 1);
});
