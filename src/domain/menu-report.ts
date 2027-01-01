import { inRange, type ReportDoc, type ReportTable } from './report';
import type { ReportItem, ReportSale, Range } from './report';

/**
 * Posisi tiap menu menurut larisnya dan untungnya. Batasnya dihitung dari menu outlet itu sendiri,
 * jadi warung kecil dan kafe besar sama-sama mendapat pembagian yang masuk akal.
 */
export type MixGroup = 'bintang' | 'laris' | 'peluang' | 'tinjau';

export const MIX_GROUPS: {
  id: MixGroup;
  label: string;
  meaning: string;
  advice: string;
}[] = [
  {
    id: 'bintang',
    label: 'Bintang',
    meaning: 'Laris dan untungnya besar',
    advice: 'Pertahankan rasanya, stoknya, dan tempatnya di urutan atas menu.',
  },
  {
    id: 'laris',
    label: 'Laris, untung tipis',
    meaning: 'Banyak dipesan, untung per porsi kecil',
    advice:
      'Naikkan harga sedikit, tekan harga modal, atau jual sebagai paket.',
  },
  {
    id: 'peluang',
    label: 'Untung besar, sepi',
    meaning: 'Jarang dipesan, untung per porsi besar',
    advice:
      'Pasang di banner, beri foto yang menarik, dan minta kasir menawarkannya.',
  },
  {
    id: 'tinjau',
    label: 'Perlu ditinjau',
    meaning: 'Jarang dipesan dan untungnya kecil',
    advice: 'Ganti resep atau harganya, atau berhenti menjualnya.',
  },
];

export interface MixRow {
  id: string;
  name: string;
  quantity: number;
  amount: number;
  /** Harga menu dikurangi harga modal, untuk semua porsi yang terjual. */
  profit: number;
  /** Untung per porsi. */
  unit: number;
  group: MixGroup;
}

export interface MenuMix {
  rows: MixRow[];
  /** Batas laris: 70% dari rata-rata terjual per menu. */
  popular: number;
  /** Batas untung: rata-rata untung per porsi dari semua yang terjual. */
  profitable: number;
}

interface MenuEntry {
  id?: string | number;
  name: string;
  price?: number;
  hpp?: number;
}

/** Ukuran umum dalam analisis menu restoran: 70% dari bagian rata-rata sudah dianggap laris. */
const POPULAR_SHARE = 0.7;

const groupOf = (popular: boolean, profitable: boolean): MixGroup => {
  if (popular) return profitable ? 'bintang' : 'laris';
  return profitable ? 'peluang' : 'tinjau';
};

export function menuMix(items: ReportItem[], menu: MenuEntry[]): MenuMix {
  const rows = new Map<string, Omit<MixRow, 'unit' | 'group'>>();
  for (const entry of menu)
    rows.set(String(entry.id), {
      id: String(entry.id),
      name: entry.name,
      quantity: 0,
      amount: 0,
      profit: 0,
    });
  for (const item of items) {
    const id = String(item.productId);
    const row = rows.get(id) ?? {
      id,
      name: item.productName,
      quantity: 0,
      amount: 0,
      profit: 0,
    };
    row.quantity += item.quantity;
    row.amount += item.subtotal;
    row.profit += item.subtotal - (Number(item.hpp) || 0) * item.quantity;
    rows.set(id, row);
  }
  const list = [...rows.values()];
  const sold = list.reduce((total, row) => total + row.quantity, 0);
  const earned = list.reduce((total, row) => total + row.profit, 0);
  const popular = list.length ? (sold / list.length) * POPULAR_SHARE : 0;
  const profitable = sold ? earned / sold : 0;
  const expected = new Map(
    menu.map((entry) => [
      String(entry.id),
      (Number(entry.price) || 0) - (Number(entry.hpp) || 0),
    ]),
  );
  return {
    popular,
    profitable,
    rows: list
      .map((row) => {
        // Menu yang belum pernah terjual dinilai dari harga jual dan harga modalnya sekarang.
        const unit = row.quantity
          ? row.profit / row.quantity
          : (expected.get(row.id) ?? 0);
        return {
          ...row,
          unit: Math.round(unit),
          group: groupOf(
            row.quantity > 0 && row.quantity >= popular,
            unit >= profitable,
          ),
        };
      })
      .sort(
        (a, b) =>
          b.profit - a.profit ||
          b.quantity - a.quantity ||
          a.name.localeCompare(b.name),
      ),
  };
}

/** Pilihan varian dan tambahan yang paling sering diambil. */
export function variantRanks(
  items: (ReportItem & { selectedVariants?: unknown })[],
): { name: string; group: string; count: number }[] {
  const ranks = new Map<
    string,
    { name: string; group: string; count: number }
  >();
  for (const item of items) {
    if (!Array.isArray(item.selectedVariants)) continue;
    for (const chosen of item.selectedVariants as Record<string, unknown>[]) {
      const name = String(chosen?.optionName ?? chosen?.name ?? '').trim();
      const group = String(chosen?.groupName ?? '').trim();
      if (!name) continue;
      const key = `${group}|${name}`;
      const row = ranks.get(key) ?? { name, group, count: 0 };
      row.count += item.quantity;
      ranks.set(key, row);
    }
  }
  return [...ranks.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

/** Dua menu yang paling sering dibeli dalam satu pesanan, bahan untuk membuat paket. */
export function boughtTogether(
  items: ReportItem[],
  limit = 10,
): { names: [string, string]; count: number; share: number }[] {
  const orders = new Map<string, Map<string, string>>();
  for (const item of items) {
    const key = String(item.transactionId);
    const menu = orders.get(key) ?? new Map<string, string>();
    menu.set(String(item.productId), item.productName);
    orders.set(key, menu);
  }
  const pairs = new Map<string, { names: [string, string]; count: number }>();
  for (const menu of orders.values()) {
    const list = [...menu].sort((a, b) => a[0].localeCompare(b[0]));
    for (let first = 0; first < list.length; first++)
      for (let second = first + 1; second < list.length; second++) {
        const key = `${list[first][0]}|${list[second][0]}`;
        const pair = pairs.get(key) ?? {
          names: [list[first][1], list[second][1]] as [string, string],
          count: 0,
        };
        pair.count += 1;
        pairs.set(key, pair);
      }
  }
  return (
    [...pairs.values()]
      // Sekali bersama bisa kebetulan, jadi baru disebut setelah dua kali.
      .filter((pair) => pair.count > 1)
      .sort((a, b) => b.count - a.count || a.names[0].localeCompare(b.names[0]))
      .slice(0, limit)
      .map((pair) => ({
        ...pair,
        share: Math.round((pair.count / orders.size) * 1000) / 10,
      }))
  );
}

export function menuReport(
  head: Pick<ReportDoc, 'place'> & Range,
  sales: ReportSale[],
  items: ReportItem[],
  menu: MenuEntry[],
): { doc: ReportDoc; mix: MenuMix } {
  const paid = new Set(
    sales
      .filter((sale) => sale.status === 'lunas' && inRange(sale.date, head))
      .map((sale) => String(sale.id)),
  );
  const sold = items.filter((item) => paid.has(String(item.transactionId)));
  const mix = menuMix(sold, menu);
  const quantity = mix.rows.reduce((total, row) => total + row.quantity, 0);
  const amount = mix.rows.reduce((total, row) => total + row.amount, 0);
  const profit = mix.rows.reduce((total, row) => total + row.profit, 0);
  const idle = mix.rows.filter((row) => !row.quantity).length;

  const groups = MIX_GROUPS.map(({ id, label }): ReportTable => ({
    title: label,
    columns: [
      { label: 'Menu' },
      { label: 'Terjual', kind: 'number' },
      { label: 'Untung per porsi', kind: 'money' },
      { label: 'Total untung', kind: 'money' },
    ],
    rows: mix.rows
      .filter((row) => row.group === id)
      .map((row) => [row.name, row.quantity, row.unit, row.profit]),
    empty: 'Tidak ada menu di kelompok ini.',
  }));
  const variants = variantRanks(sold);
  const pairs = boughtTogether(sold);
  return {
    mix,
    doc: {
      title: 'Analisis menu',
      ...head,
      facts: [
        { label: 'Untung dari menu', value: profit, money: true, main: true },
        { label: 'Porsi terjual', value: quantity, main: true },
        { label: 'Nilai penjualan menu', value: amount, money: true },
        {
          label: 'Untung per porsi',
          value: Math.round(mix.profitable),
          money: true,
        },
        {
          label: 'Menu terjual',
          value: mix.rows.length - idle,
        },
        { label: 'Menu belum laku', value: idle },
      ],
      tables: [
        ...groups,
        {
          title: 'Sering dibeli bersama',
          columns: [
            { label: 'Pasangan menu' },
            { label: 'Pesanan', kind: 'number' },
            { label: 'Dari semua', kind: 'percent' },
          ],
          rows: pairs.map((pair) => [
            pair.names.join(' dan '),
            pair.count,
            pair.share,
          ]),
          empty: 'Belum ada pasangan menu yang berulang.',
        },
        {
          title: 'Varian dan tambahan',
          columns: [
            { label: 'Pilihan' },
            { label: 'Kelompok' },
            { label: 'Diambil', kind: 'number' },
          ],
          rows: variants.map((row) => [row.name, row.group || '-', row.count]),
          empty: 'Belum ada varian yang dipilih.',
        },
      ],
    },
  };
}
