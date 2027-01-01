import {
  CheckCircle2,
  ChefHat,
  Flame,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';

export const STEP_ORDER = ['diproses', 'dimasak', 'disiapkan', 'siap'] as const;
export type Step = (typeof STEP_ORDER)[number];
export interface Stage {
  label: string;
  /** Nama untuk tab di ponsel. */ short: string;
  action: string;
  empty: string;
  icon: LucideIcon;
  bar: string;
  badge: string;
  button: string;
}

export const stagesFor = (pickup: boolean): Record<Step, Stage> => ({
  diproses: {
    label: 'Pesanan masuk',
    short: 'Masuk',
    action: 'Mulai masak',
    empty: 'Belum ada pesanan baru',
    icon: ChefHat,
    bar: 'bg-blue-600',
    badge: 'bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200',
    button: 'bg-blue-700 hover:bg-blue-800',
  },
  dimasak: {
    label: 'Dimasak',
    short: 'Dimasak',
    action: 'Selesai dimasak',
    empty: 'Tidak ada yang dimasak',
    icon: Flame,
    bar: 'bg-orange-500',
    badge:
      'bg-orange-100 text-orange-950 dark:bg-orange-500/20 dark:text-orange-200',
    button: 'bg-orange-700 hover:bg-orange-800',
  },
  disiapkan: {
    label: 'Disajikan',
    short: 'Disajikan',
    action: pickup ? 'Siap diambil' : 'Siap diantar',
    empty: 'Tidak ada yang disajikan',
    icon: UtensilsCrossed,
    bar: 'bg-violet-600',
    badge:
      'bg-violet-100 text-violet-950 dark:bg-violet-500/20 dark:text-violet-200',
    button: 'bg-violet-700 hover:bg-violet-800',
  },
  siap: {
    label: pickup ? 'Siap diambil' : 'Siap diantar',
    short: 'Siap',
    action: pickup ? 'Sudah diambil' : 'Sudah diantar',
    empty: 'Belum ada yang siap',
    icon: CheckCircle2,
    bar: 'bg-emerald-600',
    badge:
      'bg-emerald-100 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-200',
    button: 'bg-emerald-700 hover:bg-emerald-800',
  },
});
