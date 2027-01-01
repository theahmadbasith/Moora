interface VariantGroup {
  name: string;
  type: 'single' | 'multiple';
  required: boolean;
  options: { name: string; price: number }[];
}

/** Kode otomatis dari inisial nama, melanjutkan nomor terakhir dengan inisial yang sama. */
export function nextSku(
  name: string,
  existing: (string | undefined)[],
): string {
  const initials =
    name
      .trim()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map((w) => w[0].toUpperCase())
      .join('')
      .slice(0, 3) || 'PRD';
  const last = existing.reduce((max, sku) => {
    const number = sku?.startsWith(initials) ? sku.slice(initials.length) : '';
    return /^\d+$/.test(number) ? Math.max(max, Number(number)) : max;
  }, 0);
  return `${initials}${String(last + 1).padStart(4, '0')}`;
}

/** Baris kosong dibuang. Grup yang setengah terisi ditolak dengan alasannya. */
export function cleanVariants(groups: VariantGroup[]): {
  groups: VariantGroup[];
  problem: string | null;
} {
  const kept = groups
    .map((g) => ({
      ...g,
      name: g.name.trim(),
      options: g.options
        .map((o) => ({
          name: o.name.trim(),
          price: Math.max(0, Number(o.price) || 0),
        }))
        .filter((o) => o.name || o.price),
    }))
    .filter((g) => g.name || g.options.length);
  for (const g of kept) {
    if (!g.name)
      return { groups: kept, problem: 'Isi nama kelompok variannya.' };
    if (!g.options.length)
      return {
        groups: kept,
        problem: `Tambah pilihan untuk varian ${g.name}.`,
      };
    if (g.options.some((o) => !o.name))
      return {
        groups: kept,
        problem: `Ada pilihan ${g.name} yang belum diberi nama.`,
      };
    if (
      new Set(g.options.map((o) => o.name.toLowerCase())).size <
      g.options.length
    )
      return {
        groups: kept,
        problem: `Ada pilihan ${g.name} yang namanya sama.`,
      };
  }
  return { groups: kept, problem: null };
}
