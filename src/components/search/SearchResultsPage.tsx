"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import DiscountCard from "@/components/discount/DiscountCard";
import EmptyState from "@/components/products/EmptyState";
import DynamicProductFilter, {
  type DynamicFilterValues,
} from "@/components/products/DynamicProductFilter";
import { useMobileProductLayout } from "@/components/products/useMobileProductLayout";
import MobileFilterToolbar from "@/components/products/MobileFilterToolbar";
import { dynamicFilterChips } from "@/components/products/dynamicFilterChips";
import ProductSortBar from "@/components/products/ProductSortBar";
import ProductPagination, {
  PRODUCTS_PER_PAGE,
} from "@/components/products/ProductPagination";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import {
  searchStorefrontProducts,
  type StorefrontCategoryFilterSet,
  type StorefrontSearchResponse,
} from "@/lib/api/storefront";
import { isDiscountedProductCard, mapStorefrontSearchProductToCard } from "@/lib/storefront/products";
import layout from "@/app/(pages)/products/[category]/products.module.scss";
import styles from "./SearchResultsPage.module.scss";
import { useCommerce } from "@/contexts/CommerceContext";
import { usePaginationPage } from "@/lib/navigation/usePaginationPage";

type Props = {
  initialQuery: string;
  initialCategorySlug?: string;
  initialBrandSlug?: string;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

export default function SearchResultsPage({
  initialQuery,
  initialCategorySlug,
  initialBrandSlug,
}: Props) {
  const query = initialQuery.trim();
  const router = useRouter();
  const initializedFor = useRef("");
  const resultsRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<StorefrontSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [priceBounds, setPriceBounds] = useState<[number, number]>([0, 1]);
  const [filterValues, setFilterValues] = useState<DynamicFilterValues>({
    price: [0, 1],
    brandSlugs: initialBrandSlug ? [initialBrandSlug] : [],
    inStockOnly: true,
    discountedOnly: false,
    attributes: {},
    ranges: {},
  });
  const [sortFilters, setSortFilters] = useState({
    price: [0, 1] as [number, number],
    brands: [] as string[], condition: [] as string[], processor: [] as string[],
    ram: [] as string[], gpu: [] as string[], color: [] as string[], screen: [] as string[],
    sort: "default",
  });
  const { currentPage, setCurrentPage } = usePaginationPage();
  const [view, setView] = useState<"grid" | "list">("grid");
  const productLayout = useMobileProductLayout(view);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const { wishlistProductIds, toggleWishlist, addToCart } = useCommerce();

  const needsAllResults = filterValues.discountedOnly || sortFilters.sort !== "default";
  const requestPage = needsAllResults ? 1 : currentPage;
  // The discount toggle filters the already loaded products; it does not need a new search request.
  const serverFilterValues = useMemo(() => ({
    price: filterValues.price,
    brandSlugs: filterValues.brandSlugs,
    inStockOnly: filterValues.inStockOnly,
    attributes: filterValues.attributes,
    ranges: filterValues.ranges,
  }), [filterValues.price, filterValues.brandSlugs, filterValues.inStockOnly, filterValues.attributes, filterValues.ranges]);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("athome-recent-searches") ?? "[]") as string[];
      setRecentSearches(stored.filter((item) => item && item !== query).slice(0, 3));
    } catch {
      setRecentSearches([]);
    }
  }, [query]);

  const clearRecentSearches = () => {
    localStorage.removeItem("athome-recent-searches");
    setRecentSearches([]);
  };

  useEffect(() => {
    let active = true;
    const requestKey = `${query}|${initialCategorySlug ?? ""}|${initialBrandSlug ?? ""}`;
    const firstForQuery = initializedFor.current !== requestKey;
    const attr = Object.entries(serverFilterValues.attributes)
      .filter(([, values]) => values.length > 0)
      .map(([key, values]) => `${key}:${values.join("|")}`);
    const range = Object.entries(serverFilterValues.ranges)
      .filter(([, bounds]) => bounds.length === 2)
      .map(([key, bounds]) => `${key}:${bounds[0]}:${bounds[1]}`);
    const priceIsFiltered =
      !firstForQuery &&
      (serverFilterValues.price[0] !== priceBounds[0] || serverFilterValues.price[1] !== priceBounds[1]);
    const request = (page: number) =>
      searchStorefrontProducts({
        query,
        categorySlug: initialCategorySlug,
        brandSlugs: serverFilterValues.brandSlugs,
        inStockOnly: serverFilterValues.inStockOnly,
        attr,
        range,
        minPrice: priceIsFiltered ? serverFilterValues.price[0] : undefined,
        maxPrice: priceIsFiltered ? serverFilterValues.price[1] : undefined,
        page,
        pageSize: needsAllResults ? PAGE_SIZE : PRODUCTS_PER_PAGE,
      });

    if (!query && !initialCategorySlug && serverFilterValues.brandSlugs.length === 0) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    request(requestPage)
      .then(async (first) => {
        if (!needsAllResults) return first;
        const pages = Math.min(first.totalPages || 1, MAX_PAGES);
        const rest: StorefrontSearchResponse[] = [];
        for (let start = 2; start <= pages; start += 3) {
          if (!active) return first;
          rest.push(...await Promise.all(Array.from({ length: Math.min(3, pages - start + 1) }, (_, i) => request(start + i))));
        }
        return { ...first, products: [first, ...rest].flatMap((page) => page.products) };
      })
      .then((result) => {
        if (!active) return;
        setData(result);
        if (firstForQuery) {
          const bounds: [number, number] = [
            Math.floor(result.facets.minPrice ?? 0),
            Math.max(1, Math.ceil(result.facets.maxPrice ?? 1)),
          ];
          initializedFor.current = requestKey;
          setPriceBounds(bounds);
          setFilterValues((current) => ({ ...current, price: bounds }));
          setSortFilters((current) => ({ ...current, price: bounds }));
        }
      })
      .catch(() => active && setData(null))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [serverFilterValues, initialBrandSlug, initialCategorySlug, priceBounds, query, requestPage, needsAllResults]);

  const schema = useMemo<StorefrontCategoryFilterSet | null>(() => {
    if (!data?.facets) return null;
    return {
      categoryId: 0,
      filterCount: data.facets.attributes?.length ?? 0,
      totalProductCount: data.totalCount,
      brands: (data.facets.brands ?? []).map((brand, index) => ({
        brandId: index + 1,
        slug: brand.slug,
        name: brand.name,
        productCount: brand.count,
      })),
      filters: data.facets.attributes ?? [],
    };
  }, [data]);

  const products = useMemo(() => {
    const allProducts = data?.products.map(mapStorefrontSearchProductToCard) ?? [];
    const result = filterValues.discountedOnly
      ? allProducts.filter(isDiscountedProductCard)
      : allProducts;
    if (sortFilters.sort === "price-asc") result.sort((a, b) => (a.newPrice ?? 0) - (b.newPrice ?? 0));
    if (sortFilters.sort === "price-desc") result.sort((a, b) => (b.newPrice ?? 0) - (a.newPrice ?? 0));
    if (sortFilters.sort === "a-z") result.sort((a, b) => a.title.localeCompare(b.title));
    if (sortFilters.sort === "z-a") result.sort((a, b) => b.title.localeCompare(a.title));
    return result;
  }, [data, sortFilters.sort, filterValues.discountedOnly]);
  const pageStart = needsAllResults ? (currentPage - 1) * PRODUCTS_PER_PAGE : 0;
  const visibleProducts = products.slice(pageStart, pageStart + PRODUCTS_PER_PAGE);
  const resultCount = needsAllResults ? products.length : data?.totalCount ?? 0;
  const changePage = (page: number) => {
    setCurrentPage(page);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const breadcrumbs = [{ label: "მთავარი გვერდი", href: "/" }, { label: "ძებნა" }];

  if (loading && !data) return <AtHomeLoader variant="page" />;
  if (!data) return <><Breadcrumb items={breadcrumbs} /><EmptyState /></>;

  return (
    <>
      <Breadcrumb items={breadcrumbs} />
      {recentSearches.length > 0 && <section className={styles.mobileResults}>
        <div className={styles.mobileHistoryHeader}>
          <strong>მოძებნილი</strong>
          <button type="button" onClick={clearRecentSearches}>
            <img src="/icons/ArrowClockwise.svg" alt="" />
            გასუფთავება
          </button>
        </div>

        <div className={styles.mobileSearchChips}>
          {recentSearches.map((recentQuery) => (
            <button
              key={recentQuery}
              type="button"
              onClick={() => router.push(`/search?query=${encodeURIComponent(recentQuery)}`)}
            >
              {recentQuery}
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  const next = recentSearches.filter((item) => item !== recentQuery);
                  setRecentSearches(next);
                  localStorage.setItem("athome-recent-searches", JSON.stringify(next));
                }}
              >×</span>
            </button>
          ))}
        </div>

      </section>}

      <div className={`${layout.container} site-wrapper ${styles.desktopResults}`} ref={resultsRef} style={{ scrollMarginTop: "180px" }}>
        <div className={`${layout.sidebar} ${layout.desktopSidebar}`}>
          {schema && (
            <DynamicProductFilter
              schema={schema}
              values={filterValues}
              priceBounds={priceBounds}
              showDiscountedOnly
              onChange={(values) => {
                setFilterValues(values);
                setCurrentPage(1);
              }}
            />
          )}
        </div>
        <div className={layout.content}>
          <MobileFilterToolbar title={query || "ყველა პროდუქტი"} count={resultCount} sort={sortFilters.sort}
            onSort={sort => { setSortFilters(current => ({ ...current, sort })); setCurrentPage(1); }}
            open={mobileFiltersOpen} onToggle={() => setMobileFiltersOpen(open => !open)} disabled={!schema}
            {...dynamicFilterChips(schema, filterValues, priceBounds, values => { setFilterValues(values); setCurrentPage(1); })} />
          <header className={styles.header}>
            <div><span className={styles.eyebrow}>ძებნის შედეგები</span><h1>{query || "ყველა პროდუქტი"}</h1></div>
            <p>{resultCount} პროდუქტი მოიძებნა</p>
          </header>
          {data.suggestions.length > 0 && (
            <div className={styles.suggestions}>
              {data.suggestions.slice(0, 8).map((suggestion) => (
                <Link key={`${suggestion.type}-${suggestion.slug}`} href={suggestion.type === "brand" ? `/products/brand/${suggestion.slug}` : suggestion.type === "category" ? `/products/${suggestion.slug}` : `/products/search/${suggestion.slug}`}>{suggestion.label}</Link>
              ))}
            </div>
          )}
          <div className={styles.sortbar}>
            <ProductSortBar filters={sortFilters} onChange={(next) => { setSortFilters((current) => ({ ...current, ...next })); setCurrentPage(1); }} />
            <button
              type="button"
              className={`${layout.mobileFilterButton} ${mobileFiltersOpen ? layout.mobileFilterButtonActive : ""}`}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-label="ფილტრების გახსნა"
              aria-expanded={mobileFiltersOpen}
            >
              <img src="/icons/Frame 165292.svg" alt="" />
            </button>
            <div className={styles.icons}>
              <button className={`${layout.viewBtn} ${view === "grid" ? layout.viewBtnActive : ""}`} onClick={() => setView("grid")} aria-label="ბადით ჩვენება" aria-pressed={view === "grid"}><span className={`${layout.viewIcon} ${layout.viewIconGrid}`} /></button>
              <button className={`${layout.viewBtn} ${view === "list" ? layout.viewBtnActive : ""}`} onClick={() => setView("list")} aria-label="სიად ჩვენება" aria-pressed={view === "list"}><span className={`${layout.viewIcon} ${layout.viewIconList}`} /></button>
            </div>
          </div>
          {schema && mobileFiltersOpen && (
            <div className={layout.mobileFilterPanel}>
              <DynamicProductFilter
                schema={schema}
                values={filterValues}
                priceBounds={priceBounds}
                showDiscountedOnly
                compact
                onChange={(values) => {
                  setFilterValues(values);
                  setCurrentPage(1);
                  }}
              />
            </div>
          )}
          {loading ? <AtHomeLoader variant="section" /> : visibleProducts.length === 0 ? <EmptyState /> : (
            <div className={`${layout.grid} ${productLayout === "list" ? layout.gridListView : ""}`}>
              {visibleProducts.map((item) => (
                <Link key={`${item.slug}-${item.id}`} href={`/products/search/${item.slug}`} className={styles.cardLink}>
                  <DiscountCard mobileCompact {...item} id={String(item.id)} layout={productLayout} isWishlisted={wishlistProductIds.has(item.id)} onToggleWishlist={(id) => toggleWishlist(Number(id))} onAddToCart={(id) => addToCart(Number(id))} />
                </Link>
              ))}
            </div>
          )}
          <ProductPagination
            currentPage={currentPage}
            totalItems={resultCount}
            pageSize={PRODUCTS_PER_PAGE}
            onPageChange={changePage}
          />
        </div>
      </div>
    </>
  );
}
