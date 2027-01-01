import { describe, expect, it } from 'vitest';
import { moduleAllowed, type EnabledFeatures } from '@/domain/module-access';
import { EN } from '@/lib/i18n';
import { NAV } from './nav';

const visible = (features: EnabledFeatures, permitted = true) =>
  NAV.flatMap((group) => group.items)
    .filter((item) =>
      item.modules.some((module) => moduleAllowed(module, permitted, features)),
    )
    .map((item) => item.path);

describe('menu mengikuti fitur outlet', () => {
  it('tanpa self order, seluruh menunya tidak ada', () => {
    const paths = visible({ kitchen: true, selfOrder: false });
    expect(paths.filter((path) => path.includes('self-order'))).toEqual([]);
    expect(paths).toContain('/admin/cashier');
  });
  it('dengan self order, meja, banner, dan pengaturannya muncul', () => {
    expect(
      visible({ kitchen: false, selfOrder: true }).filter((path) =>
        path.includes('self-order'),
      ),
    ).toEqual([
      '/admin/self-order/tables',
      '/admin/self-order/banners',
      '/admin/self-order/settings',
    ]);
  });
  it('dapur hanya muncul bila dinyalakan', () => {
    expect(visible({ kitchen: false, selfOrder: true })).not.toContain(
      '/admin/kitchen',
    );
    expect(visible({ kitchen: true, selfOrder: false })).toContain(
      '/admin/kitchen',
    );
  });
  it('fitur yang menyala tidak menambah hak akun', () => {
    expect(visible({ kitchen: true, selfOrder: true }, false)).toEqual([]);
  });
});

describe('menu dalam bahasa Inggris', () => {
  it('semua nama dan keterangannya sudah diterjemahkan', () => {
    const texts = NAV.flatMap((group) => [
      group.label,
      ...group.items.flatMap((item) => [item.label, item.note]),
    ]);
    expect(texts.filter((text) => !(text in EN))).toEqual([]);
  });
});
