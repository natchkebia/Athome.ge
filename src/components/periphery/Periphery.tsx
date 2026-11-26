import type { StorefrontProduct } from "@/lib/api/storefront";
import StorefrontCategoryProductSection from "../shared/StorefrontCategoryProductSection";

type PeripherySectionProps = {
  initialProducts?: StorefrontProduct[];
  fallbackProducts?: StorefrontProduct[];
};

export default function PeripherySection({ initialProducts, fallbackProducts }: PeripherySectionProps) {
  return <StorefrontCategoryProductSection
    icon="/icons/Mouse.svg"
    title="პერიფერია"
    categorySlug="peripherials"
    initialProducts={initialProducts?.length ? initialProducts : fallbackProducts}
  />;
}
