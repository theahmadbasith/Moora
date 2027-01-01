import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const FORMAT_IDR = (price: number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(price);
};

export const formatReceiptTable = (t: string | number | null | undefined): string => {
  const s = String(t || '').trim();
  const lower = s.toLowerCase();
  if (!s || lower === 'bawa pulang' || lower === 'take away' || lower === 'takeaway') {
    return 'Bawa Pulang';
  }
  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const area = parts[0].trim();
    const table = parts[1].trim();
    const tableLabel = /^\d+$/.test(table) ? `Meja ${table}` : table;
    return `${tableLabel} (${area})`;
  }
  const cleanTable = s.replace(/^(meja\s+)+/i, '').trim();
  return /^\d+$/.test(cleanTable) ? `Meja ${cleanTable}` : cleanTable;
};
