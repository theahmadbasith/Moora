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

export function outletProductId(outletId: string | number, productId: string | number): string {
  return `${outletId}_${productId}`;
}

/** Data lama: tanpa outletIds berarti produk tersedia di semua outlet. */
function legacyAvailable(product: CatalogProduct, outletId: string): boolean {
  const ids = product.outletIds;
  return !Array.isArray(ids) || ids.length === 0 || ids.map(String).includes(outletId);
}

export function resolveMenu<T extends CatalogProduct>(
  products: T[],
  settings: OutletProduct[],
  outletId: string,
  brandId?: string | null,
): T[] {
  const byProduct = new Map(
    settings.filter(s => String(s.outletId) === outletId).map(s => [String(s.productId), s]),
  );
  const menu: T[] = [];
  for (const product of products) {
    if (product.brandId && brandId && product.brandId !== brandId) continue;
    const setting = byProduct.get(String(product.id));
    if (!setting) {
      // Setelah outlet punya menu sendiri, produk yang belum diatur tidak ikut tampil.
      if (byProduct.size === 0 && legacyAvailable(product, outletId)) menu.push(product);
      continue;
    }
    if (!setting.isActive) continue;
    menu.push({ ...product, price: setting.price ?? product.price, stock: setting.stock });
  }
  return menu;
}
