import type { StorefrontProduct } from "@/lib/api/storefront";

// Deals list (/discounts): a fresh random order on every page load, but products in
// our own warehouse always come first. The deals API marks them with stockStatus
// InStock / LowStock (warehouseQuantity > 0); SupplierStock means supplier-only.
const OWN_STOCK_STATUSES = new Set(["InStock", "LowStock"]);
const SUPPLIER_STOCK_STATUS = "SupplierStock";

function stockRank(product: Pick<StorefrontProduct, "stockStatus">) {
  if (OWN_STOCK_STATUSES.has(product.stockStatus)) return 0;
  if (product.stockStatus === SUPPLIER_STOCK_STATUS) return 1;
  return 2;
}

/** Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

/** Own-stock deals first, then supplier stock, then the rest — each group shuffled. */
export function randomizeDealsOwnStockFirst<T extends Pick<StorefrontProduct, "stockStatus">>(
  products: readonly T[],
  random: () => number = Math.random,
): T[] {
  const groups: T[][] = [[], [], []];
  products.forEach((product) => groups[stockRank(product)].push(product));
  return groups.flatMap((group) => shuffle(group, random));
}
