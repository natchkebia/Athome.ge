/** Backend redirectTo is one slug, never a URL or path. */
export function mergedProductPath(status: number, data: unknown, category: string, currentSlug: string, locale = "ka"): string | null {
  if (status !== 301 || !data || typeof data !== "object") return null;
  const value = data as Record<string, unknown>;
  const slug = value.redirectTo;
  if (value.code !== "PRODUCT_MERGED" || typeof slug !== "string" || slug === currentSlug ||
      !slug || slug !== slug.trim() || slug === "." || slug === ".." || /[\/\\?#%:\s\x00-\x1f\x7f]/u.test(slug)) return null;
  return `${locale === "en" ? "/en" : ""}/products/${encodeURIComponent(category)}/${encodeURIComponent(slug)}`;
}
