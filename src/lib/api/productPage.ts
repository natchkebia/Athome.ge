import { cache } from "react";
import { UPSTREAM_API_URL } from "./upstream";
import type { StorefrontProductDetail } from "./storefront";

// Shared by metadata and the page so they use the same authoritative response.
export const getProductPageData = cache(async (slug: string, locale: string): Promise<{ status: number; data: StorefrontProductDetail | null }> => {
  if (!UPSTREAM_API_URL) return { status: 503, data: null };
  try {
    const url = new URL(`/api/storefront/products/${encodeURIComponent(slug)}`, UPSTREAM_API_URL);
    url.searchParams.set("lang", locale);
    const response = await fetch(url, {
      headers: { Accept: "application/json", "X-Lang": locale },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (response.status !== 200 && response.status !== 301) return { status: response.status, data: null };
    return { status: response.status, data: await response.json() };
  } catch { return { status: 503, data: null }; }
});
