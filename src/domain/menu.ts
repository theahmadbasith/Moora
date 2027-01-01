/** Menu tiap outlet: katalog merek + pengaturan khusus outlet. */
export interface CatalogProduct {
  id?: string | number;
  price: number;
  stock: number;
  trackStock?: boolean;
  brandId?: string | null;
  outletIds?: (string | number)[];
}

export interface OutletProduct {
  id?: string;
  outletId: string;
  productId: string;
  isActive: boolean;
  /** null berarti memakai harga katalog. */
  price: number | null;
  stock: number;
  minStock?: number;
}

export function outletProductId(
  outletId: string | number,
  productId: string | number,
): string {
  return `${outletId}_${productId}`;
}

/** Data lama: tanpa outletIds berarti produk tersedia di semua outlet. */
function legacyAvailable(product: CatalogProduct, outletId: string): boolean {
  const ids = product.outletIds;
  return (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.map(String).includes(outletId)
  );
}

export function resolveMenu<T extends CatalogProduct>(
  products: T[],
  settings: OutletProduct[],
  outletId: string,
  brandId?: string | null,
): T[] {
  const byProduct = new Map(
    settings
      .filter((s) => String(s.outletId) === outletId)
      .map((s) => [String(s.productId), s]),
  );
  const menu: T[] = [];
  for (const product of products) {
    if (product.brandId && brandId && product.brandId !== brandId) continue;
    const setting = byProduct.get(String(product.id));
    if (!setting) {
      // Setelah outlet punya menu sendiri, produk yang belum diatur tidak ikut tampil.
      if (byProduct.size === 0 && legacyAvailable(product, outletId))
        menu.push(product);
      continue;
    }
    if (!setting.isActive) continue;
    menu.push({
      ...product,
      price: setting.price ?? product.price,
      stock: setting.stock,
    });
  }
  return menu;
}

/** Batas untuk outlet yang masih memakai stok katalog, karena batasnya belum bisa diatur per outlet. */
export const LOW_CATALOG_STOCK = 5;
export interface LowStock {
  key: string;
  product: string;
  outlet: string;
  stock: number;
  unit: string;
}

/** Barang yang sudah menyentuh batas stok di outletnya. Dipakai Beranda dan laporan stok. */
export function lowStock(
  products: (Pick<CatalogProduct, 'id' | 'stock' | 'trackStock'> & {
    name: string;
    unit?: string;
  })[],
  settings: OutletProduct[],
  outlets: { id?: string | number; name: string }[],
): LowStock[] {
  const counted = new Map(
    products
      .filter((p) => p.trackStock !== false)
      .map((p) => [String(p.id), p]),
  );
  const shown = new Map(outlets.map((o) => [String(o.id), o.name]));
  const own = new Set(settings.map((s) => String(s.outletId)));
  const rows: LowStock[] = [];
  for (const s of settings) {
    const product = counted.get(String(s.productId));
    const outlet = shown.get(String(s.outletId));
    if (product && outlet && s.isActive && s.stock <= (s.minStock ?? 0))
      rows.push({
        key: outletProductId(s.outletId, s.productId),
        product: product.name,
        outlet,
        stock: s.stock,
        unit: product.unit ?? '',
      });
  }
  const shared = outlets.filter((o) => !own.has(String(o.id)));
  if (shared.length)
    for (const [id, p] of counted)
      if (p.stock <= LOW_CATALOG_STOCK)
        rows.push({
          key: id,
          product: p.name,
          outlet: shared.length === 1 ? shared[0].name : 'Stok bersama',
          stock: p.stock,
          unit: p.unit ?? '',
        });
  return rows.sort(
    (a, b) => a.stock - b.stock || a.product.localeCompare(b.product),
  );
}
