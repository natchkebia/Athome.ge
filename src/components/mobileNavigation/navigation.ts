import { FiCpu, FiPercent, FiTruck, FiVolume2, FiTool, FiPhone } from "react-icons/fi";
import type { StorefrontCategory } from "@/lib/api/storefront";

// Both mobile entry points use the same real storefront routes.
export const MOBILE_NAVIGATION = [
  { href: "/configurator", ka: "კონფიგურატორი", en: "Configurator", icon: FiCpu, tone: "teal" },
  { href: "/discounts", ka: "ფასდაკლებები", en: "Discounts", icon: FiPercent, tone: "pink" },
  { href: "/delivery-info", ka: "მიწოდება", en: "Delivery", icon: FiTruck, tone: "teal" },
  { href: "/news", ka: "სიახლეები", en: "News", icon: FiVolume2, tone: "purple" },
  { href: "/services", ka: "სერვისი", en: "Service", icon: FiTool, tone: "gray" },
  { href: "/contact", ka: "კონტაქტი", en: "Contact", icon: FiPhone, tone: "gray" },
] as const;

export type MobileCategoryNode = { name: string; slug: string; iconUrl?: string; imageUrl?: string; children: MobileCategoryNode[] };

export function mobileCategoryTree(categories: StorefrontCategory[]): MobileCategoryNode[] {
  return categories.filter(category => category.productCount > 0).map(category => ({
    name: category.name,
    slug: category.slug,
    iconUrl: category.iconUrl,
    imageUrl: category.imageUrl,
    children: (category.subCategories ?? []).map(sub => ({
      name: sub.name,
      slug: sub.slug,
      iconUrl: sub.iconUrl,
      imageUrl: sub.imageUrl,
      children: (sub.miniCategories ?? []).map(mini => ({ name: mini.name, slug: mini.slug, iconUrl: mini.iconUrl, imageUrl: mini.imageUrl, children: [] })),
    })),
  }));
}
