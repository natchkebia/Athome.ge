"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Navbar.module.scss";
import MobileMenuDrawer from "../mobileNavigation/MobileMenuDrawer";
import NavbarCategory from "./NavbarCategory";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { getStorefrontCategories, type StorefrontCategory } from "@/lib/api/storefront";

type NavbarProps = {
  initialCategories?: StorefrontCategory[];
};

export default function Navbar({ initialCategories }: NavbarProps) {
  const pathname = usePathname();
  const locale = useStorefrontLocale();
  const [isCompactNavigation, setIsCompactNavigation] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [mobileCategories, setMobileCategories] = useState<
    StorefrontCategory[]
  >(
    initialCategories && initialCategories.length > 0
      ? initialCategories.filter((category) => category.productCount > 0)
      : []
  );

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1024px)");
    setIsCompactNavigation(query.matches);
    const update = () => { setIsCompactNavigation(query.matches); setIsMenuOpen(false); };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) return;

    let active = true;
    getStorefrontCategories()
      .then((data) => {
        if (active) {
          setMobileCategories(
            data.filter((category) => category.productCount > 0)
          );
        }
      })
      .catch(() => {
        if (active) setMobileCategories([]);
      });
    return () => {
      active = false;
    };
  }, [initialCategories, locale]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMenuOpen]);

  useEffect(() => {
    setIsMenuOpen(false);

  }, [pathname]);

  const closeMobileMenu = useCallback(() => {
    setIsMenuOpen(false);

  }, []);

  const menuItems =
    locale === "en"
      ? [
          { title: "Configurator", href: "/configurator" },
          { title: "Discounts", href: "/discounts" },
          { title: "Delivery", href: "/delivery-info" },
          { title: "News", href: "/news" },
          { title: "Service", href: "/services" },
          { title: "Contact", href: "/contact" },
        ]
      : [
          { title: "კონფიგურატორი", href: "/configurator" },
          { title: "ფასდაკლებები", href: "/discounts" },
          { title: "მიწოდება", href: "/delivery-info" },
          { title: "სიახლეები", href: "/news" },
          { title: "სერვისი", href: "/services" },
          { title: "კონტაქტი", href: "/contact" },
        ];

  return (
    <nav className={styles.navbar}>
      <div>
        <NavbarCategory initialCategories={initialCategories} />

        <button
          type="button"
          className={`${styles.mobileMenuButton} ${
            isMenuOpen ? styles.openButton : ""
          }`}
          onClick={() => {
            setIsMenuOpen((prev) => !prev);
          }}
          aria-label={locale === "en" ? "Open menu" : "მენიუს გახსნა"}
          aria-expanded={isMenuOpen}
          aria-controls={isCompactNavigation && isMenuOpen ? "mobile-main-menu" : undefined}
        >
          <img src="/icons/Burger.svg" alt="" />
        </button>

        <ul
          className={`${styles.menuList} ${isMenuOpen ? styles.openMenu : ""}`}
        >
          {menuItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <li key={item.href} className={styles.menuItem}>
                <Link
                  href={item.href}
                  className={`${styles.menuLink} ${
                    isActive ? styles.active : ""
                  }`}
                  onClick={() => setIsMenuOpen(false)}
                >
                  {item.title}
                </Link>
              </li>
            );
          })}
        </ul>

        {isMenuOpen && isCompactNavigation && <MobileMenuDrawer categories={mobileCategories} onClose={closeMobileMenu} />}

      </div>
    </nav>
  );
}
