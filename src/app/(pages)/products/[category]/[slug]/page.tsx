import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import ProductDetailContent from "@/components/products/ProductDetailContent";
import { getProductPageData } from "@/lib/api/productPage";
import { mergedProductPath } from "@/lib/storefront/mergedProduct";
import EmptyState from "@/components/products/EmptyState";

export default async function ProductDetailPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const locale = (await headers()).get("x-lang") === "en" ? "en" : "ka";
  const result = await getProductPageData(slug, locale);
  const target = mergedProductPath(result.status, result.data, category, slug, locale);
  if (target) permanentRedirect(target);
  if (result.status === 404) notFound();
  if (result.status !== 200 || !result.data) return <EmptyState />;
  return <ProductDetailContent product={result.data} category={category} slug={slug} />;
}
