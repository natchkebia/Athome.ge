import type { StorefrontProductCard } from "@/lib/storefront/products";

// Sort values shared by ProductSortBar and every listing page (category, brand,
// gaming, deals, search). Listings load all products, so sorting is client-side.
export const PRODUCT_SORT_VALUES = [
  "default",
  "newest",
  "best-selling",
  "price-asc",
  "price-desc",
  "a-z",
  "z-a",
] as const;

export type ProductSortValue = (typeof PRODUCT_SORT_VALUES)[number];

export function isProductSortValue(value: unknown): value is ProductSortValue {
  return typeof value === "string" && (PRODUCT_SORT_VALUES as readonly string[]).includes(value);
}

type SortableCard = Pick<StorefrontProductCard, "id" | "title" | "newPrice" | "isNew"> & {
  isTopSeller?: boolean;
};

const byNewest = (a: SortableCard, b: SortableCard) =>
  // New arrivals first, then the most recently added (higher id) products.
  Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)) || Number(b.id) - Number(a.id);

/** Returns a sorted copy; "default" keeps the backend order. */
export function sortProductCards<T extends SortableCard>(products: readonly T[], sort: string): T[] {
  const result = [...products];
  switch (sort) {
    case "newest":
      return result.sort(byNewest);
    case "best-selling":
      // Backend marks best sellers (isTopSeller); they come first, the rest keep their order.
      return result.sort((a, b) => Number(Boolean(b.isTopSeller)) - Number(Boolean(a.isTopSeller)));
    case "price-asc":
      return result.sort((a, b) => (a.newPrice ?? 0) - (b.newPrice ?? 0));
    case "price-desc":
      return result.sort((a, b) => (b.newPrice ?? 0) - (a.newPrice ?? 0));
    case "a-z":
      return result.sort((a, b) => a.title.localeCompare(b.title));
    case "z-a":
      return result.sort((a, b) => b.title.localeCompare(a.title));
    default:
      return result;
  }
}
