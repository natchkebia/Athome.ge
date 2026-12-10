"use client";

import { useEffect } from "react";
import ProductDetail from "@/components/products/ProductDetail";
import {
  StorefrontProductDetail,
} from "@/lib/api/storefront";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import { useContactProduct } from "@/components/shared/ContactProductContext";

export default function ProductDetailContent({ product, category, slug }: {
  product: StorefrontProductDetail;
  category: string;
  slug: string;
}) {
  const { setProduct: setContactProduct } = useContactProduct();

  useEffect(() => {
    if (!product?.sku) {
      setContactProduct(null);
      return;
    }

    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    setContactProduct({ name: product.name, sku: product.sku, url: url.toString(), whatsAppNumber: product.whatsAppNumber });

    return () => setContactProduct(null);
  }, [product?.name, product?.sku, product?.whatsAppNumber, category, slug, setContactProduct]);

  const productType = product.subCategory ?? product.category;
  const breadcrumbs = [
    { label: "მთავარი გვერდი", href: "/" },
    {
      label: productType.name,
      href: `/products/${productType.slug}`,
    },
    { label: product.name },
  ];

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: product.name,
            sku: product.sku,
            image: product.images?.map((image) => image.url),
            offers: {
              "@type": "Offer",
              price: product.pricing.effectivePrice,
              priceCurrency: product.pricing.currencyCode || "GEL",
              availability:
                product.isAvailable && product.stockStatus !== "OutOfStock"
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
            },
          }).replace(/</g, "\\u003c"),
        }}
      />
      <Breadcrumb items={breadcrumbs} />
      <div className="site-wrapper">
        <ProductDetail
          product={product}
          routeCategory={category}
          routeSlug={slug}
        />
      </div>
    </div>
  );
}
