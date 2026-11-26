"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { localizedPath } from "@/lib/i18n/locale";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { useCommerce } from "@/contexts/CommerceContext";
import styles from "./MobileBottomNav.module.scss";

const items = [
  { href: "/", icon: "/icons/mobile-home.svg", label: { ka: "მთავარი", en: "Home" } },
  { href: "/basket", icon: "/icons/mobile-cart.svg", label: { ka: "კალათა", en: "Cart" }, badge: "cart" },
  { href: "/discounts", icon: "/icons/mobile-sale.svg", label: { ka: "აქციები", en: "Offers" } },
  { href: "/wishlist", icon: "/icons/mobile-heart.svg", label: { ka: "რჩეულები", en: "Wishlist" }, badge: "wishlist" },
  { href: "/profile", icon: "/icons/mobile-profile.svg", label: { ka: "პროფილი", en: "Profile" } },
] as const;

export default function MobileBottomNav() {
  const pathname = usePathname();
  const locale = useStorefrontLocale();
  const currentPath = localizedPath(pathname, "ka");
  const { cart, wishlist } = useCommerce();

  return (
    <nav className={styles.nav} aria-label={locale === "en" ? "Mobile navigation" : "მობილური ნავიგაცია"}>
      {items.map((item) => {
        const active = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
        const badgeType = "badge" in item ? item.badge : undefined;
        const count = badgeType === "cart" ? cart.totalItems : badgeType === "wishlist" ? wishlist.totalItems : 0;
        const targetId = badgeType === "cart" ? "mobile-nav-cart-icon" : badgeType === "wishlist" ? "mobile-nav-wishlist-icon" : undefined;

        return (
          <Link key={item.href} href={localizedPath(item.href, locale)} className={`${styles.item} ${active ? styles.active : ""} ${item.href === "/discounts" ? styles.sale : ""}`} aria-label={item.label[locale]} aria-current={active ? "page" : undefined}>
            <span className={styles.iconWrap} id={targetId}>
              <img src={item.icon} alt="" />
              {count > 0 && <span className={styles.badge}>{count}</span>}
            </span>
            <span className={`${styles.label} ${item.href === "/discounts" ? styles.alwaysVisible : ""}`}>{item.label[locale]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
