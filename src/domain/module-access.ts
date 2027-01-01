import type { Module } from './roles';

export interface EnabledFeatures {
  kitchen: boolean;
  selfOrder: boolean;
}

/**
 * Menu yang boleh dibuka: hak akses akun digabung dengan fitur outlet.
 * Dapur, Meja & QR, banner, dan pengaturan self order tidak ada sama sekali sampai fiturnya dinyalakan.
 */
export function moduleAllowed(
  module: Module,
  permitted: boolean,
  features: EnabledFeatures,
): boolean {
  if (!permitted) return false;
  if (module === 'kitchen') return features.kitchen;
  if (module === 'selfOrder') return features.selfOrder;
  return true;
}
