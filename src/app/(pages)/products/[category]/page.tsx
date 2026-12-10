"use client";

import { PRODUCT_SORT_VALUES, sortProductCards } from "@/lib/storefront/productSort";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import styles from "./products.module.scss";
import DiscountCard from "@/components/discount/DiscountCard";
import CategoryCard from "@/components/categorSection/CategoriCard";
import DynamicProductFilter, {
  DynamicFilterValues,
} from "@/components/products/DynamicProductFilter";
import { useMobileProductLayout } from "@/components/products/useMobileProductLayout";
import MobileFilterToolbar from "@/components/products/MobileFilterToolbar";
import { dynamicFilterChips } from "@/components/products/dynamicFilterChips";
import ProductSortBar from "@/components/products/ProductSortBar";
import ProductPagination, {
  PRODUCTS_PER_PAGE,
} from "@/components/products/ProductPagination";
import EmptyState from "@/components/products/EmptyState";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import {
  getStorefrontCategories,
  getStorefrontProducts,
  getAllStorefrontProducts,
  getStorefrontCategoryFilters,
  StorefrontCategory,
  StorefrontCategoryFilterSet,
} from "@/lib/api/storefront";
import {
  mapStorefrontProductToCard,
  isDiscountedProductCard,
  StorefrontProductCard,
} from "@/lib/storefront/products";
import { useCommerce } from "@/contexts/CommerceContext";
import { useContactProduct } from "@/components/shared/ContactProductContext";
import { getCategoryLevelWhatsAppNumber } from "@/lib/api/whatsapp";
import { usePaginationPage } from "@/lib/navigation/usePaginationPage";
import {
  clearCartReplacement,
  readCartReplacement,
  type CartReplacement,
} from "@/lib/commerce/cartReplacement";

// ყველა პროდუქტი ჩაიტვირთოს (endpoint limit-ს არ ჭრის); 1000 ფარავს ყველაზე დიდ კატეგორიას.
const PRODUCT_LIMIT = 1000;
const FILTER_QUERY_PARAM = "filters";
type CategoryLevel = "categories" | "subcategories" | "minicategories";

type PersistedFilters = {
  price: [number, number];
  brandSlugs: string[];
  discountedOnly: boolean;
  attributes: Record<string, string[]>;
  ranges: Record<string, number[]>;
  sort: string;
};

function parsePersistedFilters(
  raw: string | null,
  priceBounds: [number, number]
): PersistedFilters | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedFilters>;
    const parsedPrice = Array.isArray(parsed.price) ? parsed.price : [];
    const minPrice = Number(parsedPrice[0]);
    const maxPrice = Number(parsedPrice[1]);
    const price: [number, number] =
      Number.isFinite(minPrice) && Number.isFinite(maxPrice)
        ? [
            Math.max(priceBounds[0], Math.min(minPrice, priceBounds[1])),
            Math.max(priceBounds[0], Math.min(maxPrice, priceBounds[1])),
          ]
        : priceBounds;

    const attributes = Object.fromEntries(
      Object.entries(parsed.attributes ?? {}).flatMap(([key, values]) =>
        Array.isArray(values)
          ? [[key, values.filter((value): value is string => typeof value === "string")]]
          : []
      )
    );
    const ranges = Object.fromEntries(
      Object.entries(parsed.ranges ?? {}).flatMap(([key, values]) =>
        Array.isArray(values) && values.length === 2 && values.every(Number.isFinite)
          ? [[key, values.map(Number)]]
          : []
      )
    );
    const allowedSorts = new Set<string>(PRODUCT_SORT_VALUES);

    return {
      price: price[0] <= price[1] ? price : priceBounds,
      brandSlugs: Array.isArray(parsed.brandSlugs)
        ? parsed.brandSlugs.filter(
            (value): value is string => typeof value === "string"
          )
        : [],
      discountedOnly: parsed.discountedOnly === true,
      attributes,
      ranges,
      sort:
        typeof parsed.sort === "string" && allowedSorts.has(parsed.sort)
          ? parsed.sort
          : "default",
    };
  } catch {
    return null;
  }
}

function hasDynamicFilters(
  values: DynamicFilterValues,
  priceBounds: [number, number]
) {
  return (
    values.price[0] !== priceBounds[0] ||
    values.price[1] !== priceBounds[1] ||
    values.brandSlugs.length > 0 ||
    values.discountedOnly === true ||
    Object.values(values.attributes).some((items) => items.length > 0) ||
    Object.values(values.ranges).some((items) => items.length === 2)
  );
}

// ქვეკატეგორიის ბარათების ფონის ფერები (მთავარი გვერდის კატეგორიების მსგავსი).
const SUBCAT_BG = [
  "#F0F8F8",
  "#F8F2F8",
  "#F9EEEE",
  "#F6F8FB",
  "#F6F8FB",
  "#F6F8FB",
  "#F6F8FB",
  "#F7F7FC",
];

function ProductsPageInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [cartReplacement, setCartReplacement] = useState<CartReplacement | null>(null);
  const initialFilterQueryRef = useRef(searchParams.get(FILTER_QUERY_PARAM));
  const [filters, setFilters] = useState({
    price: [0, 8500] as [number, number],
    brands: [] as string[],
    condition: [] as string[],
    processor: [] as string[],
    ram: [] as string[],
    gpu: [] as string[],
    color: [] as string[],
    screen: [] as string[],
    sort: "default",
  });

  useEffect(() => {
    const replacementId = Number(searchParams.get("replaceCartProductId"));
    const stored = readCartReplacement();
    setCartReplacement(stored && stored.productId === replacementId ? stored : null);
  }, [searchParams]);

  const cancelCartReplacement = () => {
    clearCartReplacement();
    setCartReplacement(null);
    const next = new URLSearchParams(searchParams.toString());
    next.delete("replaceCartProductId");
    router.replace(next.size > 0 ? `${pathname}?${next.toString()}` : pathname);
  };
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [products, setProducts] = useState<StorefrontProductCard[]>([]);
  const [filterSchema, setFilterSchema] =
    useState<StorefrontCategoryFilterSet | null>(null);
  const [priceBounds, setPriceBounds] = useState<[number, number]>([0, 8500]);
  const [dynamicFilters, setDynamicFilters] = useState<DynamicFilterValues>({
    price: [0, 8500],
    brandSlugs: [],
    inStockOnly: true,
    discountedOnly: false,
    attributes: {},
    ranges: {},
  });
  const [dynamicFiltersActive, setDynamicFiltersActive] = useState(false);
  // undefined = ჯერ იტვირთება; null = ვერ მოიძებნა; object = ჩატვირთულია.
  const [categoryDetails, setCategoryDetails] =
    useState<StorefrontCategory | null | undefined>(undefined);
  const [categoryLevel, setCategoryLevel] =
    useState<CategoryLevel | null | undefined>(undefined);
  const [categoryName, setCategoryName] = useState("");
  const { setCategory: setContactCategory } = useContactProduct();
  const [resolvedCategorySlug, setResolvedCategorySlug] = useState("");
  const [subcatImages, setSubcatImages] = useState<Record<string, string>>({});
  // ქვეკატეგორიის ნამდვილი რაოდენობა — ხის productCount არასანდოა, ამიტომ
  // listing-ის იმავე წყაროდან (products endpoint totalCount) ვიღებთ.
  const [subcatCounts, setSubcatCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const { currentPage, setCurrentPage } = usePaginationPage();
  const [view, setView] = useState<"grid" | "list">("grid");
  const productLayout = useMobileProductLayout(view);
  const { wishlistProductIds, toggleWishlist, addToCart } = useCommerce();

  const params = useParams();
  // [category] param ინახავს ნებისმიერი დონის slug-ს (category/sub/mini) —
  // by-category endpoint ყველა მათგანზე ზუსტად იმ დონის პროდუქტებს აბრუნებს.
  const category = decodeURIComponent(params.category as string);

  useEffect(() => {
    initialFilterQueryRef.current = searchParams.get(FILTER_QUERY_PARAM);
  }, [category, searchParams]);

  useEffect(() => {
    let isMounted = true;
    setCategoryDetails(undefined);
    setCategoryLevel(undefined);
    setResolvedCategorySlug("");

    getStorefrontCategories()
      .then((categories) => {
        if (!isMounted) return;

        const topCategory = categories.find((item) => item.slug === category);
        if (topCategory) {
          setContactCategory({ name: topCategory.name, whatsAppNumber: topCategory.whatsAppNumber });
          setCategoryDetails(topCategory);
          setCategoryLevel("categories");
          setCategoryName(topCategory.name);
          setResolvedCategorySlug(category);
          return;
        }

        for (const top of categories) {
          const subCategory = top.subCategories.find(
            (item) => item.slug === category
          );
          if (subCategory) {
            setContactCategory({ name: subCategory.name, whatsAppNumber: subCategory.whatsAppNumber ?? null });
            void getCategoryLevelWhatsAppNumber("subcategories", category)
              .then((number) => { if (isMounted && number) setContactCategory({ name: subCategory.name, whatsAppNumber: number }); })
              .catch(() => {});
            setCategoryDetails(null);
            setCategoryLevel("subcategories");
            setCategoryName(subCategory.name);
            setResolvedCategorySlug(category);
            return;
          }

          for (const sub of top.subCategories) {
            const miniCategory = sub.miniCategories.find(
              (item) => item.slug === category
            );
            if (miniCategory) {
              setContactCategory({ name: miniCategory.name, whatsAppNumber: miniCategory.whatsAppNumber ?? null });
              void getCategoryLevelWhatsAppNumber("minicategories", category)
                .then((number) => { if (isMounted && number) setContactCategory({ name: miniCategory.name, whatsAppNumber: number }); })
                .catch(() => {});
              setCategoryDetails(null);
              setCategoryLevel("minicategories");
              setCategoryName(miniCategory.name);
              setResolvedCategorySlug(category);
              return;
            }
          }
        }

        setCategoryDetails(null);
        setCategoryLevel(null);
        setCategoryName(category);
        setResolvedCategorySlug(category);
      })
      .catch(() => {
        if (isMounted) {
          setCategoryDetails(null);
          setCategoryLevel(null);
          setCategoryName(category);
          setResolvedCategorySlug(category);
        }
      });

    return () => {
      isMounted = false;
      setContactCategory(null);
    };
  }, [category, setContactCategory]);

  useEffect(() => {
    if (categoryLevel === undefined || resolvedCategorySlug !== category) return;

    let active = true;
    setFilterSchema(null);
    setDynamicFiltersActive(false);
    if (categoryLevel === null) return;

    getStorefrontCategoryFilters(category, categoryLevel)
      .then((schema) => {
        if (active) setFilterSchema(schema);
      })
      .catch(() => {
        if (active) setFilterSchema(null);
      });

    return () => {
      active = false;
    };
  }, [category, categoryLevel, resolvedCategorySlug]);

  useEffect(() => {
    // კატეგორიის დეტალებს ველოდებით; თუ ქვეკატეგორიები აქვს, პროდუქტებს არ ვტვირთავთ
    // (ნაცვლად ბრტყელი სიისა — ქვეკატეგორიების grid გამოჩნდება).
    if (
      categoryDetails === undefined ||
      categoryLevel === undefined ||
      resolvedCategorySlug !== category
    ) {
      return;
    }
    if (categoryDetails && (categoryDetails.subCategories?.length ?? 0) > 0) {
      setProducts([]);
      setLoading(false);
      return;
    }

    let isMounted = true;

    setLoading(true);
    // Legacy by-category endpoint backend-ზე შედეგებს ჭრის (მაგ. 92-დან 28).
    // Paged products endpoint სრულ totalCount-ს აბრუნებს ყველა დონეზე.
    const productsRequest = getAllStorefrontProducts({
      pageSize: PRODUCT_LIMIT,
      categorySlug: categoryLevel === "categories" ? category : undefined,
      subCategorySlug: categoryLevel === "subcategories" ? category : undefined,
      miniCategorySlug: categoryLevel === "minicategories" ? category : undefined,
    });

    productsRequest
      .then((list) => {
        if (!isMounted) return;
        const cards = list.map(mapStorefrontProductToCard);
        setProducts(cards);
        const highestPrice = Math.max(
          0,
          ...cards.map((product) => product.newPrice ?? 0)
        );
        const nextBounds: [number, number] = [
          0,
          Math.max(1, Math.ceil(highestPrice / 100) * 100),
        ];
        const restored = parsePersistedFilters(
          initialFilterQueryRef.current,
          nextBounds
        );
        const nextDynamicFilters: DynamicFilterValues = restored
          ? {
              price: restored.price,
              brandSlugs: restored.brandSlugs,
              inStockOnly: true,
              discountedOnly: restored.discountedOnly,
              attributes: restored.attributes,
              ranges: restored.ranges,
            }
          : {
              price: nextBounds,
              brandSlugs: [],
              inStockOnly: true,
              discountedOnly: false,
              attributes: {},
              ranges: {},
            };
        setPriceBounds(nextBounds);
        setDynamicFilters(nextDynamicFilters);
        setDynamicFiltersActive(
          restored !== null && hasDynamicFilters(nextDynamicFilters, nextBounds)
        );
        setFilters((current) => ({
          ...current,
          sort: restored?.sort ?? "default",
        }));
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
  }, [category, categoryDetails, categoryLevel, resolvedCategorySlug]);

  const filterSubCategoryId = filterSchema?.subCategoryId;
  const filterMiniCategoryId = filterSchema?.miniCategoryId;
  const hasFilterSchema = filterSchema !== null;
  const serverDynamicFilters = useMemo(() => ({
    price: dynamicFilters.price,
    brandSlugs: dynamicFilters.brandSlugs,
    inStockOnly: dynamicFilters.inStockOnly,
    attributes: dynamicFilters.attributes,
    ranges: dynamicFilters.ranges,
  }), [dynamicFilters.price, dynamicFilters.brandSlugs, dynamicFilters.inStockOnly, dynamicFilters.attributes, dynamicFilters.ranges]);

  useEffect(() => {
    if (!dynamicFiltersActive || !hasFilterSchema) return;
    let active = true;

    const attr = Object.entries(serverDynamicFilters.attributes)
      .filter(([, values]) => values.length > 0)
      .map(([fieldKey, values]) => `${fieldKey}:${values.join("|")}`);
    const range = Object.entries(serverDynamicFilters.ranges)
      .filter(([, bounds]) => bounds.length === 2)
      .map(([fieldKey, bounds]) => `${fieldKey}:${bounds[0]}:${bounds[1]}`);

    const baseQuery = {
      pageSize: PRODUCT_LIMIT,
      brandSlugs: serverDynamicFilters.brandSlugs,
      inStockOnly: serverDynamicFilters.inStockOnly,
      categorySlug:
        !filterSubCategoryId && !filterMiniCategoryId
          ? category
          : undefined,
      subCategorySlug:
        filterSubCategoryId && !filterMiniCategoryId
          ? category
          : undefined,
      miniCategorySlug: filterMiniCategoryId ? category : undefined,
      minPrice:
        serverDynamicFilters.price[0] !== priceBounds[0]
          ? serverDynamicFilters.price[0]
          : undefined,
      maxPrice:
        serverDynamicFilters.price[1] !== priceBounds[1]
          ? serverDynamicFilters.price[1]
          : undefined,
    };

    setLoading(true);

    void (async () => {
      try {
        // Facet schema იმავე არჩევანებით ახლდება: სხვა ფილტრებში მხოლოდ
        // მიმდინარე შედეგებთან თავსებადი option-ები და count-ები რჩება.
        if (!categoryLevel) return;

        const nextSchemaPromise = getStorefrontCategoryFilters(
          category,
          categoryLevel,
          {
            attr,
            range,
            brandSlugs: serverDynamicFilters.brandSlugs,
            inStockOnly: serverDynamicFilters.inStockOnly,
            minPrice: baseQuery.minPrice,
            maxPrice: baseQuery.maxPrice,
          }
        );

        // Backend-ის products endpoint მრავალ Attr-ს ამ ეტაპზე სრულად არ
        // კვეთს. ამიტომ თითო field-ის შედეგებს ცალ-ცალკე ვიღებთ:
        // ერთი field-ის option-ები OR-ია, სხვადასხვა field-ები კი AND.
        const groups = await Promise.all([
          ...Object.entries(serverDynamicFilters.attributes)
            .filter(([, values]) => values.length > 0)
            .map(async ([fieldKey, values]) => {
              return getAllStorefrontProducts({
                ...baseQuery,
                attr: [`${fieldKey}:${values.join("|")}`],
              });
            }),
          ...Object.entries(serverDynamicFilters.ranges)
            .filter(([, bounds]) => bounds.length === 2)
            .map(async ([fieldKey, bounds]) => {
              return getAllStorefrontProducts({
                ...baseQuery,
                range: [`${fieldKey}:${bounds[0]}:${bounds[1]}`],
              });
            }),
        ]);

        const resultItems =
          groups.length === 0
            ? await getAllStorefrontProducts(baseQuery)
            : groups[0].filter((product) =>
                groups
                  .slice(1)
                  .every((group) =>
                    group.some((candidate) => candidate.id === product.id)
                  )
              );
        const nextSchema = await nextSchemaPromise;

        if (active) {
          setFilterSchema(nextSchema);
          setProducts(resultItems.map(mapStorefrontProductToCard));
        }
      } catch {
        if (active) setProducts([]);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [
    category,
    categoryLevel,
    serverDynamicFilters,
    dynamicFiltersActive,
    hasFilterSchema,
    filterSubCategoryId,
    filterMiniCategoryId,
    priceBounds,
  ]);

  // ქვეკატეგორიის ბარათზე მხოლოდ backend-ში მისთვის ატვირთული imageUrl ჩანს.
  // თუ სურათი ჯერ არ არის, ადგილი ცარიელი რჩება. რაოდენობა კი იმავე მარაგში
  // არსებული სრული სიიდან ითვლება, რასაც ქვეკატეგორიის შიდა გვერდი აჩვენებს.
  useEffect(() => {
    const subs = categoryDetails?.subCategories ?? [];
    if (subs.length === 0) {
      setSubcatImages({});
      setSubcatCounts({});
      return;
    }

    let isMounted = true;

    Promise.all(
      subs.map((sub) =>
        // მხოლოდ რაოდენობა გვჭირდება — მთელი სიის ნაცვლად totalCount (1 ჩანაწერი).
        getStorefrontProducts({
          subCategorySlug: sub.slug,
          pageSize: 1,
        })
          .then((page) => ({ count: page.totalCount }))
          .catch(() => ({ count: undefined }))
      )
    ).then((results) => {
      if (!isMounted) return;
      const imageMap: Record<string, string> = {};
      const countMap: Record<string, number> = {};
      subs.forEach((sub, index) => {
        imageMap[sub.slug] = sub.imageUrl?.trim() || "";
        if (typeof results[index].count === "number") {
          countMap[sub.slug] = results[index].count as number;
        }
      });
      setSubcatImages(imageMap);
      setSubcatCounts(countMap);
    });

    return () => {
      isMounted = false;
    };
  }, [categoryDetails]);

  const filteredProducts = useMemo(() => {
    const result = dynamicFilters.discountedOnly
      ? products.filter(isDiscountedProductCard)
      : [...products];

    return sortProductCards(result, filters.sort);
  }, [products, filters.sort, dynamicFilters.discountedOnly]);

  const persistFilters = (
    values: DynamicFilterValues,
    sort: string = filters.sort
  ) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    const shouldPersist =
      hasDynamicFilters(values, priceBounds) || sort !== "default";

    if (shouldPersist) {
      nextParams.set(
        FILTER_QUERY_PARAM,
        JSON.stringify({
          price: values.price,
          brandSlugs: values.brandSlugs,
          discountedOnly: values.discountedOnly === true,
          attributes: values.attributes,
          ranges: values.ranges,
          sort,
        } satisfies PersistedFilters)
      );
    } else {
      nextParams.delete(FILTER_QUERY_PARAM);
    }
    nextParams.delete("page");

    const query = nextParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const applyDynamicFilters = (values: DynamicFilterValues) => {
    setDynamicFilters(values);
    setDynamicFiltersActive(true);
    setCurrentPage(1);
    persistFilters(values);
  };

  const handleUpdateFilters = (newValues: Partial<typeof filters>) => {
    const nextSort = newValues.sort ?? filters.sort;
    setFilters((prev) => ({ ...prev, ...newValues }));
    persistFilters(dynamicFilters, nextSort);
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
    setCurrentPage(1);
  };

  const pageStart = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const visibleProducts = filteredProducts.slice(
    pageStart,
    pageStart + PRODUCTS_PER_PAGE
  );
  const breadcrumbs = [
    { label: "მთავარი გვერდი", href: "/" },
    { label: categoryDetails?.name || categoryName || category },
  ];

  const subCategories = categoryDetails?.subCategories ?? [];

  // კატეგორიის დეტალები ჯერ იტვირთება.
  if (categoryDetails === undefined) return <AtHomeLoader variant="page" />;

  // კატეგორიას ქვეკატეგორიები აქვს → დაჯგუფებული landing (ბრტყელი სიის ნაცვლად).
  if (subCategories.length > 0) {
    return (
      <>
        <Breadcrumb items={breadcrumbs} />
        <div className={styles.subcatPage}>
          <h1 className={styles.subcatTitle}>
            {categoryDetails?.name || category}
          </h1>
          <div className={styles.subcatGrid}>
            {subCategories.map((sub, index) => (
              <CategoryCard
                key={sub.slug}
                title={sub.name}
                image={subcatImages[sub.slug] || undefined}
                bgColor={SUBCAT_BG[index % SUBCAT_BG.length]}
                slug={sub.slug}
                count={subcatCounts[sub.slug] ?? sub.productCount}
              />
            ))}
          </div>
        </div>
      </>
    );
  }

  if (loading && !dynamicFiltersActive) return <AtHomeLoader variant="page" />;
  if (products.length === 0 && !dynamicFiltersActive) {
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
      {cartReplacement && (
        <div className={`${styles.replacementNotice} site-wrapper`} role="status">
          <span aria-hidden="true">↻</span>
          <div>
            <strong>{`„${cartReplacement.productName}“ — ამოცვლის რეჟიმი`}</strong>
            <p>აირჩიეთ ახალი პროდუქტი და დააჭირეთ „დამატებას“ — ძველი პროდუქტი კალათაში ავტომატურად ჩანაცვლდება.</p>
          </div>
          <button type="button" onClick={cancelCartReplacement}>გაუქმება</button>
        </div>
      )}
      <div className={`${styles.container} site-wrapper`}>
        <div className={`${styles.sidebar} ${styles.desktopSidebar}`}>
          {filterSchema && (
            <DynamicProductFilter
              schema={filterSchema}
              values={dynamicFilters}
              priceBounds={priceBounds}
              showDiscountedOnly
              onChange={(values) => {
                applyDynamicFilters(values);
              }}
            />
          )}
        </div>

        <div className={styles.content}>
          <MobileFilterToolbar title={categoryDetails?.name || categoryName || category} count={filteredProducts.length}
            sort={filters.sort} onSort={sort => handleUpdateFilters({ sort })}
            open={mobileFiltersOpen} onToggle={() => setMobileFiltersOpen(open => !open)} disabled={!filterSchema}
            {...dynamicFilterChips(filterSchema, dynamicFilters, priceBounds, applyDynamicFilters)} />
          <div className={styles.sortbarWrapper}>
            <ProductSortBar filters={filters} onChange={handleUpdateFilters} />
            {filterSchema && (
              <button
                type="button"
                className={`${styles.mobileFilterButton} ${
                  mobileFiltersOpen ? styles.mobileFilterButtonActive : ""
                }`}
                onClick={() => setMobileFiltersOpen((current) => !current)}
                aria-label="ფილტრების გახსნა"
                aria-expanded={mobileFiltersOpen}
              >
                <img src="/icons/Frame 165292.svg" alt="" />
              </button>
            )}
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

          {filterSchema && mobileFiltersOpen && (
            <div className={styles.mobileFilterPanel}>
              <DynamicProductFilter
                schema={filterSchema}
                values={dynamicFilters}
                priceBounds={priceBounds}
                showDiscountedOnly
                compact
                onChange={(values) => {
                  applyDynamicFilters(values);
                }}
              />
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

export default function ProductsPage() {
  return (
    <Suspense fallback={<AtHomeLoader variant="page" />}>
      <ProductsPageInner />
    </Suspense>
  );
}
