
// ── Mapper: snake_case (Google Sheets) → camelCase (TypeScript) ───────────

export function mapCategory(r: Record<string, unknown>) {
  return {
    id: r.id as number,
    name: r.name as string,
    color: r.color as string,
    icon: r.icon as string,
    createdAt: new Date(r.created_at as string)
  };
}

export function mapProduct(r: Record<string, unknown>) {
  return {
    id: r.id as number,
    name: r.name as string,
    sku: r.sku as string,
    categoryId: r.category_id as number,
    price: Number(r.price),
    hpp: Number(r.hpp),
    stock: Number(r.stock),
    unit: r.unit as string,
    variants: (r.variants as any) ?? [],
    photo: r.photo as string | undefined,
    barcode: r.barcode as string | undefined,
    createdAt: new Date(r.created_at as string),
    updatedAt: new Date(r.updated_at as string)
  };
}
