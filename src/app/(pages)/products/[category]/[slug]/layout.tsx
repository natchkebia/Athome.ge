import type { Metadata } from "next";
import { headers } from "next/headers";
import { entityMeta } from "@/lib/admin/entity-meta";
import { getProductPageData } from "@/lib/api/productPage";
import { mergedProductPath } from "@/lib/storefront/mergedProduct";
import { permanentRedirect } from "next/navigation";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ithome.ge";

type Props = {
  children: React.ReactNode;
  params: Promise<{ category: string; slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params;
  const requestHeaders = await headers();
  const locale = requestHeaders.get("x-lang") === "en" ? "en" : "ka";
  const kaPath = `/products/${encodeURIComponent(category)}/${encodeURIComponent(slug)}`;
  const currentPath = locale === "en" ? `/en${kaPath}` : kaPath;
  const result = await getProductPageData(slug, locale);
  const target = mergedProductPath(result.status, result.data, category, slug, locale);
  if (target) permanentRedirect(target);
  const product = result.status === 200 ? result.data : null;

  const title = product?.seo?.metaTitle || product?.name || "Athome.ge";
  const description = product?.seo?.metaDescription;
  const image = product?.seo?.ogImageUrl || product?.images?.[0]?.url;

  return {
    title,
    description,
    alternates: {
      canonical: `${SITE_URL}${currentPath}`,
      languages: {
        ka: `${SITE_URL}${kaPath}`,
        en: `${SITE_URL}/en${kaPath}`,
        "x-default": `${SITE_URL}${kaPath}`,
      },
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${currentPath}`,
      ...(image ? { images: [image] } : {}),
    },
    twitter: { card: "summary_large_image", title, description, ...(image ? { images: [image] } : {}) },
    other: {
      "og:type": "product",
      ...entityMeta("product", product?.id),
    },
  };
}

export default function ProductMetadataLayout({ children }: Props) {
  return children;
}
