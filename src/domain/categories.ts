export interface CategoryLike {
  id?: string | number;
  name: string;
  color: string;
  icon: string;
  order?: number;
  isDeleted?: number | boolean;
  needsKitchen?: boolean;
}

/** Urutan yang diatur toko. Kategori tanpa urutan di belakang menurut nama. */
export const sortCategories = <T extends CategoryLike>(rows: T[]): T[] =>
  rows
    .filter((c) => !c.isDeleted)
    .sort(
      (a, b) =>
        (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name),
    );
