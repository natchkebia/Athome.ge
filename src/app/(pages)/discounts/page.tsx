"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "../products/[category]/products.module.scss";
import filterStyles from "@/components/discount/DealsCategoryFilter.module.scss";
import { useMobileProductLayout } from "@/components/products/useMobileProductLayout";
import MobileFilterToolbar from "@/components/products/MobileFilterToolbar";
import DiscountCard from "@/components/discount/DiscountCard";
import DealsCategoryFilter from "@/components/discount/DealsCategoryFilter";
import ProductPagination, { PRODUCTS_PER_PAGE } from "@/components/products/ProductPagination";
import EmptyState from "@/components/products/EmptyState";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import { getAllDealStorefrontProducts, getDealStorefrontCategories, type StorefrontDealCategory, type StorefrontProduct } from "@/lib/api/storefront";
import { mapStorefrontProductToCard } from "@/lib/storefront/products";
import { randomizeDealsOwnStockFirst } from "@/lib/storefront/dealOrder";
import { useCommerce } from "@/contexts/CommerceContext";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { usePaginationPage } from "@/lib/navigation/usePaginationPage";

const DEAL_CATEGORY_QUERY_PARAM = "dealCategory";
const DEAL_CATEGORY_STORAGE_KEY = "athome:discount-category-filters";

export default function DiscountsPage() {
  const en = useStorefrontLocale() === "en";
  const pathname = usePathname();
  const router = useRouter();
  const { wishlistProductIds, toggleWishlist, addToCart } = useCommerce();
  const { currentPage, setCurrentPage } = usePaginationPage();
  const [availableDeals, setAvailableDeals] = useState<StorefrontProduct[]>([]);
  const [categories, setCategories] = useState<StorefrontDealCategory[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sort, setSort] = useState("default");
  const [view, setView] = useState<"grid" | "list">("grid");
  const productLayout = useMobileProductLayout(view);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const urlSlugs = new URLSearchParams(window.location.search)
      .getAll(DEAL_CATEGORY_QUERY_PARAM)
      .map((slug) => slug.trim())
      .filter(Boolean);
    let storedSlugs: string[] = [];

    try {
      const storedValue = window.sessionStorage.getItem(DEAL_CATEGORY_STORAGE_KEY);
      const parsedValue = storedValue ? JSON.parse(storedValue) : [];
      if (Array.isArray(parsedValue)) {
        storedSlugs = parsedValue.filter((slug): slug is string => typeof slug === "string" && slug.trim().length > 0);
      }
    } catch {
      storedSlugs = [];
    }

    const restoredSlugs = urlSlugs.length > 0 ? urlSlugs : storedSlugs;
    setSelectedSlugs([...new Set(restoredSlugs)]);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getDealStorefrontCategories(), getAllDealStorefrontProducts()])
      .then(([categoryItems, products]) => {
        if (!active) return;
        const inStockProducts = products.filter((product) => product.isAvailable);
        // New random order on every load; own-warehouse deals stay on top.
        setAvailableDeals(randomizeDealsOwnStockFirst(inStockProducts));
        setCategories(categoryItems);
      })
      .catch(() => {
        if (!active) return;
        setAvailableDeals([]);
        setCategories([]);
        setLoadFailed(true);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setCategoriesLoading(false);
      });
    return () => { active = false; };
  }, []);

  const productIdsByCategorySlug = useMemo(() => {
    const index = new Map<string, Set<number>>();
    categories.forEach((category) => index.set(category.slug, new Set<number>()));

    availableDeals.forEach((product) => {
      const slugs = [product.category?.slug, product.subCategory?.slug].filter(Boolean) as string[];
      slugs.forEach((slug) => index.get(slug)?.add(product.id));
    });

    return index;
  }, [availableDeals, categories]);

  const visibleCategories = useMemo(() => categories
    .map((category) => ({
      ...category,
      count: productIdsByCategorySlug.get(category.slug)?.size ?? 0,
    }))
    .filter((category) => category.count > 0), [categories, productIdsByCategorySlug]);

  const matchingProducts = useMemo(() => {
    if (selectedSlugs.length === 0) return availableDeals.map(mapStorefrontProductToCard);

    const selectedProductIds = new Set<number>();
    selectedSlugs.forEach((slug) => {
      productIdsByCategorySlug.get(slug)?.forEach((id) => selectedProductIds.add(id));
    });

    return availableDeals
      .filter((product) => selectedProductIds.has(product.id))
      .map(mapStorefrontProductToCard);
  }, [availableDeals, productIdsByCategorySlug, selectedSlugs]);

  const totalCount = matchingProducts.length;

  const sortedProducts = useMemo(() => {
    const result = [...matchingProducts];
    if (sort === "price-asc") result.sort((a,b) => (a.newPrice ?? 0) - (b.newPrice ?? 0));
    if (sort === "price-desc") result.sort((a,b) => (b.newPrice ?? 0) - (a.newPrice ?? 0));
    if (sort === "a-z") result.sort((a,b) => a.title.localeCompare(b.title));
    if (sort === "z-a") result.sort((a,b) => b.title.localeCompare(a.title));
    return result;
  }, [matchingProducts, sort]);

  const products = useMemo(() => {
    const start = (currentPage - 1) * PRODUCTS_PER_PAGE;
    return sortedProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [currentPage, sortedProducts]);

  const categoryNames = useMemo(() => new Map(visibleCategories.map((category) => [category.slug, category.name])), [visibleCategories]);
  const updateCategories = (slugs: string[]) => {
    const uniqueSlugs = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
    setSelectedSlugs(uniqueSlugs);
    if (uniqueSlugs.length > 0) {
      window.sessionStorage.setItem(DEAL_CATEGORY_STORAGE_KEY, JSON.stringify(uniqueSlugs));
    } else {
      window.sessionStorage.removeItem(DEAL_CATEGORY_STORAGE_KEY);
    }

    const url = new URL(window.location.href);
    url.searchParams.delete("page");
    url.searchParams.delete(DEAL_CATEGORY_QUERY_PARAM);
    uniqueSlugs.forEach((slug) => url.searchParams.append(DEAL_CATEGORY_QUERY_PARAM, slug));
    const query = url.searchParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const breadcrumbs = en
    ? [{ label: "Home", href: "/" }, { label: "Discounts" }]
    : [{ label: "მთავარი გვერდი", href: "/" }, { label: "ფასდაკლებები" }];

  return (
    <>
      <Breadcrumb items={breadcrumbs} />
      <div className={`${styles.container} site-wrapper`}>
        <div className={`${styles.sidebar} ${styles.desktopSidebar} ${filterStyles.sidebar}`}>
          <DealsCategoryFilter categories={visibleCategories} selectedSlugs={selectedSlugs} loading={categoriesLoading} onChange={updateCategories} />
        </div>

        <div className={styles.content}>
          <MobileFilterToolbar title={en ? "Discounts" : "ფასდაკლებები"} count={totalCount} sort={sort} onSort={next => { setSort(next); setCurrentPage(1); }}
            open={mobileFiltersOpen} onToggle={() => setMobileFiltersOpen(open => !open)} disabled={categoriesLoading}
            applied={selectedSlugs.map(slug => ({ id: slug, label: categoryNames.get(slug) ?? slug, onClick: () => updateCategories(selectedSlugs.filter(s => s !== slug)) }))}
            quick={visibleCategories.filter(c => !selectedSlugs.includes(c.slug)).slice(0, 6).map(c => ({ id: c.slug, label: c.name, onClick: () => updateCategories([...selectedSlugs, c.slug]) }))} />
          <div className={styles.sortbarWrapper}>
            <span className={filterStyles.resultsCount}>{en ? "Found" : "ნაპოვნია"} <strong>{totalCount}</strong> {en ? "deals" : "ფასდაკლება"}</span>
            <button type="button" className={`${styles.mobileFilterButton} ${mobileFiltersOpen ? styles.mobileFilterButtonActive : ""}`} onClick={() => setMobileFiltersOpen((open) => !open)} aria-label={en ? "Toggle category filters" : "კატეგორიების ფილტრის გახსნა"} aria-expanded={mobileFiltersOpen}>
              <img src="/icons/Frame 165292.svg" alt="" />
            </button>
            <div className={styles.iconsWrapper}>
              <button className={`${styles.viewBtn} ${view === "grid" ? styles.viewBtnActive : ""}`} onClick={() => setView("grid")} aria-label={en ? "Grid view" : "ბადით ჩვენება"} aria-pressed={view === "grid"}><span className={`${styles.viewIcon} ${styles.viewIconGrid}`} /></button>
              <button className={`${styles.viewBtn} ${view === "list" ? styles.viewBtnActive : ""}`} onClick={() => setView("list")} aria-label={en ? "List view" : "სიად ჩვენება"} aria-pressed={view === "list"}><span className={`${styles.viewIcon} ${styles.viewIconList}`} /></button>
            </div>
          </div>

          {mobileFiltersOpen && <div className={styles.mobileFilterPanel}><DealsCategoryFilter categories={visibleCategories} selectedSlugs={selectedSlugs} loading={categoriesLoading} onChange={updateCategories} /></div>}

          {selectedSlugs.length > 0 && (
            <div className={styles.activeFilters}>
              {selectedSlugs.map((slug) => (
                <div key={slug} className={styles.filterTag}>
                  {categoryNames.get(slug) ?? slug}
                  <button type="button" aria-label={en ? `Remove ${categoryNames.get(slug) ?? slug}` : `${categoryNames.get(slug) ?? slug} ფილტრის მოხსნა`} onClick={() => updateCategories(selectedSlugs.filter((item) => item !== slug))}>×</button>
                </div>
              ))}
            </div>
          )}

          {loading ? <AtHomeLoader variant="section" /> : loadFailed || products.length === 0 ? <EmptyState /> : (
            <div className={`${styles.grid} ${productLayout === "list" ? styles.gridListView : ""}`}>
              {products.map((item) => (
                <Link key={item.id} href={`/products/${item.category}/${item.slug}`} className={styles.cardLink} style={{ textDecoration: "none", color: "inherit" }}>
                  <DiscountCard mobileCompact {...item} id={String(item.id)} layout={productLayout} isWishlisted={wishlistProductIds.has(item.id)} onToggleWishlist={(id) => toggleWishlist(Number(id))} onAddToCart={(id) => addToCart(Number(id))} />
                </Link>
              ))}
            </div>
          )}

          <ProductPagination currentPage={currentPage} totalItems={totalCount} onPageChange={setCurrentPage} locale={en ? "en" : "ka"} />
        </div>
      </div>
    </>
  );
}
