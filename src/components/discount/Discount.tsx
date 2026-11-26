"use client";

import Link from "next/link";
import { localizedPath } from "@/lib/i18n/locale";
import { useEffect, useState } from "react";
import styles from "./Discount.module.scss";
import DiscountSlider from "./DiscountSlider";
import MobileDeals from "./MobileDeals";
import { getDealStorefrontProducts } from "@/lib/api/storefront";
import {
  mapStorefrontProductToCard,
  StorefrontProductCard,
} from "@/lib/storefront/products";
import { usePageLoading } from "@/contexts/LoadingContext";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";

import { StorefrontProduct } from "@/lib/api/storefront";

// tab label -> backend category slug (deal card carries the top-level slug)
const FILTER_SLUGS: Record<string, string> = {
  კომპიუტერები: "computers",
  მონიტორები: "monitors-and-screens",
  "კომპიუტერის ნაწილები": "computer-parts",
  პერიფერიულიები: "peripherials",
  ნოუთბუქები: "laptop",
};

type DiscountProps = {
  initialProducts?: StorefrontProduct[];
  initialDailyOffers?: StorefrontProduct[];
};

export default function Discount({ initialProducts, initialDailyOffers }: DiscountProps) {
  const locale = useStorefrontLocale();
  const filters = Object.keys(FILTER_SLUGS);
  const filterLabels: Record<string, string> = {
    კომპიუტერები: "Computers",
    მონიტორები: "Monitors",
    "კომპიუტერის ნაწილები": "Computer parts",
    პერიფერიულიები: "Peripherals",
    ნოუთბუქები: "Laptops",
  };

  const initialMapped = (initialProducts ?? []).map(mapStorefrontProductToCard);
  const [sourceProducts, setSourceProducts] = useState(initialProducts ?? []);
  const [activeFilter, setActiveFilter] = useState(filters[0]);
  const [products, setProducts] =
    useState<StorefrontProductCard[]>(initialMapped);
  const [loading, setLoading] = useState(initialMapped.length === 0);

  usePageLoading(loading);

  useEffect(() => {
    if (initialProducts && initialProducts.length > 0) return;

    let isMounted = true;

    setLoading(true);

    getDealStorefrontProducts(48)
      .then((response) => {
        if (isMounted) {
          setSourceProducts(response.items);
          setProducts(response.items.map(mapStorefrontProductToCard));
        }
      })
      .catch(() => {
        if (isMounted) setProducts([]);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [initialProducts]);


  const availableFilters = filters.filter((filter) => {
    const slug = FILTER_SLUGS[filter];
    return products.some((product) =>
      product.category === slug || product.subCategory === slug
    );
  });

  useEffect(() => {
    if (availableFilters.length > 0 && !availableFilters.includes(activeFilter)) {
      setActiveFilter(availableFilters[0]);
    }
  }, [activeFilter, availableFilters]);

  // real slug-based filtering — ვამოწმებთ ორივე დონეს: ბარათი ატარებს ზედა
  // კატეგორიის slug-საც (მაგ. "computers") და ქვეკატეგორიისასაც (მაგ. "laptop"),
  // ამიტომ tab-ის slug ნებისმიერ დონეს ერგება.
  const filteredProducts = products.filter((p) => {
    const slug = FILTER_SLUGS[activeFilter];
    return p.category === slug || p.subCategory === slug;
  });

  const handleFilterClick = (filter: string) => {
    setActiveFilter(filter);
  };

  if (loading) return null;
  if (products.length === 0 && !initialDailyOffers?.some((product) => product.isDealOfDay)) return null;

  return (
    <>
      <MobileDeals products={sourceProducts} dailyOffers={initialDailyOffers} />
      {availableFilters.length > 0 && <div className={styles.desktopDeals}>
      {/* ზედა ფილტრები — ვიზუალი რჩება */}
      <div className={styles.filtersWrapper}>
        <Link href={localizedPath("/discounts", locale)} className={styles.left}>
          <img src="/icons/Percentage.svg" alt="Percentage" />
          <span className={styles.discountText}>{locale === "en" ? "Discounts" : "ფასდაკლება"}</span>
        </Link>
        <div className={styles.right}>
          {availableFilters.map((filter) => (
            <button
              key={filter}
              className={`${styles.filterBtn} ${
                activeFilter === filter ? styles.active : ""
              }`}
              onClick={() => handleFilterClick(filter)}
            >
              {locale === "en" ? filterLabels[filter] : filter}
            </button>
          ))}
        </div>
      </div>

      {/* სლაიდერი — არჩეული კატეგორიის ფასდაკლებები */}
      {filteredProducts.length > 0 && <DiscountSlider desktopTwoRows products={filteredProducts} />}
      </div>}
    </>
  );
}
