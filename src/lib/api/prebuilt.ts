import { apiRequest } from "./client";
import type { ConfiguratorBrandFacet, ConfiguratorIssue, ConfiguratorProductCard } from "./configurator";
import type { StorefrontCategoryFilter } from "./storefront";

export type PrebuiltPart = {
  slot: string;
  /** #23: another part of this slot can be added (SSD, HDD, RAM, case fan …). */
  canAdd?: boolean;
  productId: number;
  productName: string;
  /** Storefront product slug; null when the part has no public page. */
  slug?: string | null;
  thumbnailUrl?: string | null;
  unitPrice: number;
  quantity: number;
  isSwappable: boolean;
  available: number;
};

export type PrebuiltConfiguration = {
  productId: number;
  name: string;
  /** 2026-12-08: the machine's own slug and main image (stored path — resolve like any cart imageUrl). */
  slug?: string | null;
  imageUrl?: string | null;
  basePrice: number;
  buildableUnits: number;
  parts: PrebuiltPart[];
  /** #23: every slot that accepts an addition, incl. ones not yet in the build (e.g. StorageHdd). Absent on older backends. */
  addableSlots?: string[];
};

export type PrebuiltOption = {
  product: ConfiguratorProductCard;
  priceDelta: number;
  newPrice: number;
};

export type PrebuiltOptionsResponse = {
  slot: string;
  currentProductId: number;
  currentName: string;
  currentSlug?: string | null;
  currentUnitPrice: number;
  hiddenByCompatibility: number;
  options: PrebuiltOption[];
  // Facets/paging (backend 2026-12-04 "prebuilt swap filters"). Absent on older backends.
  /** Attribute facets — same CategoryFilterDto as the category page and configurator; compatible parts only. */
  filters?: StorefrontCategoryFilter[];
  brands?: ConfiguratorBrandFacet[];
  page?: number;
  pageSize?: number;
  totalCount?: number;
  totalPages?: number;
};

export type PrebuiltOptionsQuery = {
  search?: string;
  brandSlugs?: string[];
  minPrice?: number;
  maxPrice?: number;
  /** code → values; one `attr=code:v1|v2` per code (OR inside, AND between codes). */
  attributes?: Record<string, string[]>;
  /** code → [min, max]; either bound may be missing. */
  ranges?: Record<string, (number | undefined)[]>;
  sortBy?: string;
  /** #23: options for an addition (`?add=true`): priceDelta = the added part's price, currentProductId = 0. */
  add?: boolean;
  page?: number;
  pageSize?: number;
};

/** #23: `add: true` + `quantity` (1–8) = a part added on top of the build; otherwise a replacement. */
export type PrebuiltSwap = { componentProductId: number; add?: boolean; quantity?: number };

export type PrebuiltQuote = {
  productId: number;
  /** 2026-12-08: the machine's name/slug/image — swaps never change them. Absent on older backends. */
  name?: string | null;
  slug?: string | null;
  imageUrl?: string | null;
  basePrice: number;
  price: number;
  totalPrice?: number;
  priceDelta: number;
  buildableUnits: number;
  blockingIssues: ConfiguratorIssue[];
  parts: PrebuiltPart[];
};

export function getPrebuiltConfiguration(productId: number) {
  return apiRequest<PrebuiltConfiguration>(`/api/storefront/prebuilt/${productId}`, {
    useProxy: true,
  });
}

export function getPrebuiltSlotOptions(productId: number, slot: string, params: PrebuiltOptionsQuery = {}) {
  return apiRequest<PrebuiltOptionsResponse>(
    `/api/storefront/prebuilt/${productId}/slots/${encodeURIComponent(slot)}/options`,
    {
      query: {
        search: params.search?.trim() || undefined,
        // Repeated keys (brandSlugs=a&brandSlugs=b, attr=…&attr=…) — never comma-joined.
        brandSlugs: params.brandSlugs?.length ? params.brandSlugs : undefined,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
        attr: Object.entries(params.attributes ?? {})
          .filter(([, values]) => values.length > 0)
          .map(([code, values]) => `${code}:${values.join("|")}`),
        range: Object.entries(params.ranges ?? {})
          .filter(([, bounds]) => bounds.length >= 2 && (bounds[0] != null || bounds[1] != null))
          .map(([code, bounds]) => `${code}:${bounds[0] ?? ""}:${bounds[1] ?? ""}`),
        sortBy: params.sortBy,
        add: params.add ? true : undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 1000,
      },
      useProxy: true,
    },
  );
}

/** All pages of the options list (the swap modal shows one scrollable list). */
export async function getAllPrebuiltSlotOptions(productId: number, slot: string, params: PrebuiltOptionsQuery = {}) {
  const first = await getPrebuiltSlotOptions(productId, slot, { ...params, page: 1 });
  const totalPages = Math.min(first.totalPages ?? 1, 20);
  if (totalPages <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      getPrebuiltSlotOptions(productId, slot, { ...params, page: index + 2, pageSize: first.pageSize ?? params.pageSize }),
    ),
  );
  return { ...first, options: [...first.options, ...rest.flatMap((page) => page.options)] };
}

/** Price is always the quote's — never summed on the client. Additions travel inside `swaps` (#23). */
export function quotePrebuiltConfiguration(productId: number, swaps: PrebuiltSwap[]) {
  return apiRequest<PrebuiltQuote>(`/api/storefront/prebuilt/${productId}/quote`, {
    method: "POST",
    body: JSON.stringify(swaps),
    useProxy: true,
  });
}
