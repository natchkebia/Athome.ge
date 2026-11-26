"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import styles from "../../products/[category]/products.module.scss";
import DiscountCard from "@/components/discount/DiscountCard";
import ProductFilter from "@/components/products/ProductFilter";
import { useMobileProductLayout } from "@/components/products/useMobileProductLayout";
import MobileFilterToolbar from "@/components/products/MobileFilterToolbar";
import ProductSortBar from "@/components/products/ProductSortBar";
import ProductPagination, {
  PRODUCTS_PER_PAGE,
} from "@/components/products/ProductPagination";
import EmptyState from "@/components/products/EmptyState";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import {
  getCategoryProductsBySlugs,
  PERIPHERAL_PARENT_CATEGORY,
  type ConfiguratorProductCard,
} from "@/lib/api/configurator";
import {
  normalizeMediaUrl,
  isDiscountedProductCard,
  StorefrontProductCard,
} from "@/lib/storefront/products";
import { getStorefrontProductsByCategory } from "@/lib/api/storefront";
import { mapStorefrontProductToCard } from "@/lib/storefront/products";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { useCommerce } from "@/contexts/CommerceContext";
import { usePaginationPage } from "@/lib/navigation/usePaginationPage";

const SLUG_LABELS: Record<string, string> = {
  "tables-and-chairs": "მაგიდები და სავარძლები",
  monitor: "გეიმინგ მონიტორი",
  keyboard: "გეიმინგ კლავიატურა",
  laptop: "გეიმინგ ნოუთბუქი",
  "gaming-chair": "გეიმინგ სავარძელი",
  console: "სათამაშო კონსოლი",
};

// ყველა პროდუქტი ჩაიტვირთოს (backend default 24-ია); 1000 ცხადად ფარავს ყველაზე დიდ კატეგორიას.
const PRODUCT_LIMIT = 1000;

function mapCard(card: ConfiguratorProductCard, slug: string): StorefrontProductCard {
  return {
    id: card.id,
    image: normalizeMediaUrl(card.thumbnailUrl ?? undefined),
    title: card.name ?? "",
    oldPrice:
      card.compareAtPrice && card.compareAtPrice > card.effectivePrice
        ? card.compareAtPrice
        : undefined,
    newPrice: card.effectivePrice,
    discount: card.discountPercent ?? 0,
    isNew: false,
    category: slug,
    slug: card.slug ?? "",
  };
}

function GamingResultsInner() {
  const params = useParams();
  const slug = decodeURIComponent(params.slug as string);
  const locale = useStorefrontLocale();
  const categoryTitle = slug === "tables-and-chairs" && locale === "en"
    ? "Desks and chairs" : SLUG_LABELS[slug] || slug;
  const { wishlistProductIds, toggleWishlist, addToCart } = useCommerce();

  const [filters, setFilters] = useState({
    price: [0, 8500] as [number, number],
    brands: [] as string[],
    condition: [] as string[],
    processor: [] as string[],
    ram: [] as string[],
    gpu: [] as string[],
    color: [] as string[],
    screen: [] as string[],
    discountedOnly: false,
    sort: "default",
  });

  const [products, setProducts] = useState<StorefrontProductCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtersActive, setFiltersActive] = useState(false);
  const { currentPage, setCurrentPage } = usePaginationPage();
  const [view, setView] = useState<"grid" | "list">("grid");
  const productLayout = useMobileProductLayout(view);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const request = slug === "tables-and-chairs"
      ? Promise.all(["table", "gaming-chair"].map(category => getStorefrontProductsByCategory(category, PRODUCT_LIMIT)))
          .then(groups => {
            const combined = new Map<number, StorefrontProductCard>();
            const length = Math.max(...groups.map(group => group.length), 0);
            for (let index = 0; index < length; index++) {
              for (const group of groups) {
                const product = group[index];
                if (product?.isAvailable && product.stockStatus !== "OutOfStock") {
                  combined.set(product.id, mapStorefrontProductToCard(product));
                }
              }
            }
            return [...combined.values()];
          })
      : getCategoryProductsBySlugs(PERIPHERAL_PARENT_CATEGORY, [slug], PRODUCT_LIMIT)
          .then(items => (items ?? []).map(card => mapCard(card, slug)));
    request.then(items => {
        if (!active) return;
        setProducts(items);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const filteredProducts = useMemo(() => {
    if (!filtersActive) return products;
    let result = [...products];

    if (filters.price[0] !== 0 || filters.price[1] !== 8500) {
      result = result.filter(
        (p) =>
          (p.newPrice ?? 0) >= filters.price[0] &&
          (p.newPrice ?? 0) <= filters.price[1]
      );
    }
    if (filters.discountedOnly) result = result.filter(isDiscountedProductCard);

    const filterKeys: (keyof typeof filters)[] = [
      "brands",
      "condition",
      "processor",
      "ram",
      "gpu",
      "color",
      "screen",
    ];

    filterKeys.forEach((key) => {
      const values = filters[key] as string[];
      if (values.length > 0) {
        result = result.filter((p) =>
          values.some((v) => p.title.toLowerCase().includes(v.toLowerCase()))
        );
      }
    });

    if (filters.sort === "price-asc")
      result.sort((a, b) => (a.newPrice ?? 0) - (b.newPrice ?? 0));
    if (filters.sort === "price-desc")
      result.sort((a, b) => (b.newPrice ?? 0) - (a.newPrice ?? 0));
    if (filters.sort === "a-z")
      result.sort((a, b) => a.title.localeCompare(b.title));
    if (filters.sort === "z-a")
      result.sort((a, b) => b.title.localeCompare(a.title));

    return result;
  }, [products, filters, filtersActive]);

  const handleUpdateFilters = (newValues: Partial<typeof filters>) => {
    setFilters((prev) => ({ ...prev, ...newValues }));
    setFiltersActive(true);
    setCurrentPage(1);
  };

  const allFilterKeys = [
    "brands",
    "condition",
    "processor",
    "ram",
    "gpu",
    "color",
    "screen",
  ] as const;

  type FilterKey = (typeof allFilterKeys)[number];

  const activeFilters = allFilterKeys.flatMap((key) =>
    (filters[key] as string[]).map((value: string) => ({ key, value }))
  );

  const priceActive =
    filters.price[0] !== 0 || filters.price[1] !== 8500
      ? {
          key: "price" as const,
          value: `${filters.price[0]}₾ - ${filters.price[1]}₾`,
        }
      : null;

  const allActiveFilters = priceActive
    ? [priceActive, ...activeFilters]
    : activeFilters;

  const handleRemoveFilter = (key: string, value: string) => {
    if (key === "price") {
      setFilters((prev) => ({ ...prev, price: [0, 8500] }));
    } else {
      setFilters((prev) => ({
        ...prev,
        [key]: (prev[key as FilterKey] as string[]).filter((v) => v !== value),
      }));
    }
    setFiltersActive(true);
    setCurrentPage(1);
  };

  const pageStart = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const visibleProducts = filteredProducts.slice(
    pageStart,
    pageStart + PRODUCTS_PER_PAGE
  );

  const breadcrumbs = [
    { label: "მთავარი გვერდი", href: "/" },
    { label: categoryTitle },
  ];

  if (loading) return <AtHomeLoader variant="page" />;
  if (products.length === 0) {
    return (
      <>
        <Breadcrumb items={breadcrumbs} />
        <EmptyState />
      </>
    );
  }

  return (
    <>
      <Breadcrumb items={breadcrumbs} />
      <div className={`${styles.container} site-wrapper`}>
        <div className={`${styles.sidebar} ${styles.desktopSidebar}`}>
          <ProductFilter basicOnly={slug === "tables-and-chairs"} filters={filters} onChange={handleUpdateFilters} />
        </div>

        <div className={styles.content}>
          <MobileFilterToolbar title={categoryTitle} count={filteredProducts.length}
            sort={filters.sort} onSort={sort => handleUpdateFilters({ sort })} open={mobileFiltersOpen} onToggle={() => setMobileFiltersOpen(open => !open)}
            applied={[...allActiveFilters.map(f => ({ id: `${f.key}:${f.value}`, label: f.value, onClick: () => handleRemoveFilter(f.key, f.value) })),
              ...(filters.discountedOnly ? [{ id: "discount", label: "ფასდაკლებული", onClick: () => handleUpdateFilters({ discountedOnly: false }) }] : [])]}
            quick={filters.discountedOnly ? [] : [{ id: "discount", label: "ფასდაკლებული", onClick: () => handleUpdateFilters({ discountedOnly: true }) }]} />
          <div className={styles.sortbarWrapper}>
            <ProductSortBar filters={filters} onChange={handleUpdateFilters} />
            <button
              type="button"
              className={`${styles.mobileFilterButton} ${mobileFiltersOpen ? styles.mobileFilterButtonActive : ""}`}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-label="ფილტრების გახსნა"
              aria-expanded={mobileFiltersOpen}
            >
              <img src="/icons/Frame 165292.svg" alt="" />
            </button>
            <div className={styles.iconsWrapper}>
              <button
                className={`${styles.viewBtn} ${
                  view === "grid" ? styles.viewBtnActive : ""
                }`}
                onClick={() => setView("grid")}
                aria-label="ბადით ჩვენება"
                aria-pressed={view === "grid"}
              >
                <span className={`${styles.viewIcon} ${styles.viewIconGrid}`} />
              </button>
              <button
                className={`${styles.viewBtn} ${
                  view === "list" ? styles.viewBtnActive : ""
                }`}
                onClick={() => setView("list")}
                aria-label="სიად ჩვენება"
                aria-pressed={view === "list"}
              >
                <span className={`${styles.viewIcon} ${styles.viewIconList}`} />
              </button>
            </div>
          </div>

          {mobileFiltersOpen && (
            <div className={styles.mobileFilterPanel}>
              <ProductFilter basicOnly={slug === "tables-and-chairs"} filters={filters} onChange={handleUpdateFilters} />
            </div>
          )}

          {allActiveFilters.length > 0 && (
            <div className={styles.activeFilters}>
              {allActiveFilters.map((filter) => (
                <div
                  key={`${filter.key}-${filter.value}`}
                  className={styles.filterTag}
                >
                  {filter.value}
                  <button
                    onClick={() => handleRemoveFilter(filter.key, filter.value)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {visibleProducts.length === 0 ? (
            <EmptyState />
          ) : (
            <div
              className={`${styles.grid} ${
                productLayout === "list" ? styles.gridListView : ""
              }`}
            >
              {visibleProducts.map((item) => (
                <Link
                  key={item.id}
                  href={`/products/${item.category}/${item.slug}`}
                  className={styles.cardLink}
                  style={{ textDecoration: "none", color: "inherit" }}
                >
                  <DiscountCard
                    mobileCompact
                    {...item}
                    id={String(item.id)}
                    layout={productLayout}
                    isWishlisted={wishlistProductIds.has(item.id)}
                    onToggleWishlist={(id) => toggleWishlist(Number(id))}
                    onAddToCart={(id) => addToCart(Number(id))}
                  />
                </Link>
              ))}
            </div>
          )}

          <ProductPagination
            currentPage={currentPage}
            totalItems={filteredProducts.length}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>
    </>
  );
}

export default function GamingResultsPage() {
  return (
    <Suspense fallback={<AtHomeLoader variant="page" />}>
      <GamingResultsInner />
    </Suspense>
  );
}
