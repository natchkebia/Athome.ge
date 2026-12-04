"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import styles from "./Configurator.module.scss";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import ProductThumb from "./ProductThumb";
import {
  ConfiguratorCategoryKey,
  ConfiguratorProduct,
  SelectedConfiguratorProduct,
} from "./configuratorTypes";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import {
  configuratorPortLabel,
  type ConfiguratorAddMode,
  type ConfiguratorBrandFacet,
  type ConfiguratorPortUsage,
} from "@/lib/api/configurator";
import type { StorefrontCategoryFilter, StorefrontCategoryFilterSet } from "@/lib/api/storefront";
import DynamicProductFilter, { type DynamicFilterValues } from "../products/DynamicProductFilter";

type Props = {
  categoryKey?: ConfiguratorCategoryKey;
  title: string;
  products: ConfiguratorProduct[];
  loading?: boolean;
  error?: string | null;
  selectedProducts: SelectedConfiguratorProduct[];
  onClose: () => void;
  onSelect: (
    product: ConfiguratorProduct,
    quantity: number,
  ) => Promise<ProductSelectionResult>;
  onUpdateQuantity: (product: ConfiguratorProduct, quantity: number) => void;
  brands?: ConfiguratorBrandFacet[];
  filters?: StorefrontCategoryFilter[];
  filterValues: DynamicFilterValues;
  priceBounds: [number, number];
  onFilterValuesChange: (values: DynamicFilterValues) => void;
  hiddenByCompatibility?: number;
  hiddenByStock?: number;
  totalCount?: number;
  selectionHints?: string[];
  onClearCompatibilityFilter?: () => void;
  onRetry?: () => void;
  acceptsMultiple?: boolean;
  ports?: ConfiguratorPortUsage[];
  /** Server-driven add button (F2). Absent on older backends → local fallback. */
  addMode?: ConfiguratorAddMode | null;
  /** RAM: items hidden because another kit is already selected. */
  hiddenBySameModel?: number;
  /** Extra context above the list (e.g. the part being replaced). */
  headerNote?: ReactNode;
};

export type ProductSelectionResult = {
  allowed: boolean;
  message?: string;
};

const EN_SPEC_LABELS: Record<string, string> = {
  ჩიპსეტი: "Chipset", სოკეტი: "Socket", მეხსიერება: "Memory", ფორმფაქტორი: "Form factor",
  ბირთვი: "Cores", ნაკადი: "Threads", მოცულობა: "Capacity", ტიპი: "Type", სიხშირე: "Frequency",
  ზომა: "Size", განახლება: "Refresh rate", პანელი: "Panel", მიკროფონი: "Microphone",
  განათება: "Lighting", სენსორი: "Sensor", კავშირი: "Connection", სიმძლავრე: "Power",
  სერტიფიკატი: "Certification", მოდულარული: "Modular", ვენტილატორი: "Fan", ფერი: "Color",
  ქულერები: "Fans", გვერდი: "Side panel", ინტერფეისი: "Interface", სიჩქარე: "Speed",
  ვერსია: "Version", ლიცენზია: "License", არქიტექტურა: "Architecture",
};

const ALWAYS_OPEN_FILTERS: Partial<Record<ConfiguratorCategoryKey, string[]>> = {
  processor: ["cpu_series"],
  motherboard: ["chipset"],
  ram: ["ram_capacity_gb", "memory_type"],
  gpu: ["gpu_chipset", "gpu_memory_gb"],
  storage: ["storage_capacity", "storage_form_factor"],
  drive: ["storage_capacity"],
  psu: ["psu_wattage_w"],
  case: ["case_type"],
};

const KA_FILTER_NAME_OVERRIDES: Partial<
  Record<ConfiguratorCategoryKey, Record<string, string>>
> = {
  motherboard: { motherboard_form_factor: "დედა დაფის ფორმ-ფაქტორი" },
  case: { motherboard_support: "დედა დაფის მხარდაჭერა" },
};

export default function ConfiguratorProductModal({
  categoryKey,
  title,
  products,
  loading = false,
  error = null,
  selectedProducts,
  onClose,
  onSelect,
  onUpdateQuantity,
  brands = [],
  filters = [],
  filterValues,
  priceBounds,
  onFilterValuesChange,
  hiddenByCompatibility = 0,
  hiddenByStock = 0,
  totalCount = 0,
  selectionHints = [],
  onClearCompatibilityFilter,
  onRetry,
  acceptsMultiple = false,
  ports = [],
  addMode = null,
  hiddenBySameModel = 0,
  headerNote,
}: Props) {
  const en = useStorefrontLocale() === "en";
  const titleId = useId();
  const [searchValue, setSearchValue] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [checkingProductId, setCheckingProductId] = useState<number | null>(null);
  const [compatibilityErrors, setCompatibilityErrors] = useState<
    Record<number, string>
  >({});

  const [quantities, setQuantities] = useState<Record<number, number>>(() => {
    return selectedProducts.reduce<Record<number, number>>((acc, product) => {
      acc[product.id] = product.quantity;
      return acc;
    }, {});
  });

  const filteredProducts = useMemo(() => {
    const search = searchValue.trim().toLowerCase();

    return products.filter((product) => {
      const productText = [
        product.title,
        product.price.toString(),
        product.stock.toString(),
        ...product.specs.flatMap((spec) => [spec.label, spec.value]),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = !search || productText.includes(search);

      return matchesSearch;
    });
  }, [products, searchValue]);

  const schema = useMemo<StorefrontCategoryFilterSet>(() => ({
    categoryId: 0,
    filterCount: filters.length,
    totalProductCount: totalCount,
    filters,
    brands: brands.map((brand) => ({
      brandId: brand.id,
      slug: brand.slug,
      name: brand.name,
      productCount: brand.productCount,
    })),
  }), [brands, filters, totalCount]);
  const effectiveFilterValues = filterValues.price[0] === 0 && filterValues.price[1] === 0
    ? { ...filterValues, price: priceBounds }
    : filterValues;

  const normalizeQuantity = (value: string, stock: number) => {
    const numericValue = Number(value) || 1;
    return stock > 0 ? Math.min(Math.max(1, numericValue), stock) : 1;
  };

  const getSelectedProduct = (productId: number) => {
    return selectedProducts.find((product) => product.id === productId);
  };

  const handleQuantityChange = (
    product: ConfiguratorProduct,
    value: string,
  ) => {
    const quantity = normalizeQuantity(value, product.stock);

    setQuantities((prev) => ({
      ...prev,
      [product.id]: quantity,
    }));

    const selectedProduct = getSelectedProduct(product.id);

    if (selectedProduct) {
      onUpdateQuantity(product, quantity);
    }
  };

  const getQuantity = (product: ConfiguratorProduct) => {
    const selectedProduct = getSelectedProduct(product.id);

    if (selectedProduct) {
      return quantities[product.id] || selectedProduct.quantity;
    }

    return quantities[product.id] || 1;
  };

  const handleSelect = async (
    product: ConfiguratorProduct,
    quantity: number,
  ) => {
    setCheckingProductId(product.id);
    setCompatibilityErrors((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });

    try {
      const result = await onSelect(product, quantity);
      if (!result.allowed) {
        setCompatibilityErrors((prev) => ({
          ...prev,
          [product.id]:
            result.message || (en ? "This product is not compatible with the selected components." : "ეს პროდუქტი არჩეულ კომპონენტებთან თავსებადი არ არის."),
        }));
      }
    } finally {
      setCheckingProductId(null);
    }
  };

  // Adding the same product again raises its quantity (one row per distinct product).
  const handleAddSame = (product: ConfiguratorProduct) => {
    const next = getQuantity(product) + 1;
    if (product.stock > 0 && next > product.stock) {
      setCompatibilityErrors((prev) => ({
        ...prev,
        [product.id]: en ? "No more units in stock." : "მარაგში მეტი ერთეული აღარ არის.",
      }));
      return;
    }
    handleQuantityChange(product, String(next));
  };

  const canAddMore = addMode === "addSame" || addMode === "addAnother";
  const addMoreLabel = en ? "Add another" : "კიდევ ერთის დამატება";
  const fullLabel = en ? "No free slot" : "ადგილი აღარ არის";

  const newProductLabel = () => {
    switch (addMode) {
      case "add": return en ? "Add" : "დამატება";
      case "addSame":
      case "addAnother": return addMoreLabel;
      case "replace": return en ? "Replace" : "შეცვლა";
      case "full": return fullLabel;
      default:
        return acceptsMultiple
          ? addMoreLabel
          : selectedProducts.length > 0
            ? en ? "Replace" : "შეცვლა"
            : en ? "Add" : "დამატება";
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          className={styles.modalClose}
          onClick={onClose}
          aria-label={en ? "Close" : "დახურვა"}
        >
          ×
        </button>

        <h2 id={titleId}>{title}</h2>

        <div
          className={`${styles.modalContent} ${
            mobileFiltersOpen ? styles.modalContentFiltersOpen : ""
          }`}
        >
          <div className={styles.mobileModalFilterBar}>
            <span>{en ? "Products" : "პროდუქტები"}</span>
            <button
              type="button"
              className={styles.mobileModalFilterToggle}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-label={en ? "Toggle filters" : "ფილტრების გახსნა ან დახურვა"}
              aria-expanded={mobileFiltersOpen}
            >
              <img src="/icons/Frame 165292.svg" alt="" aria-hidden="true" />
            </button>
          </div>

          <aside
            className={`${styles.modalFilters} ${
              mobileFiltersOpen ? styles.modalFiltersOpen : ""
            }`}
          >
            <div className={styles.modalSearch}>
              <input
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder={en ? "Search products..." : "ვეძებოთ რას ეძებ?..."}
              />
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" />
                <path d="M16 16L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>

            <DynamicProductFilter
              schema={schema}
              values={effectiveFilterValues}
              priceBounds={priceBounds}
              onChange={onFilterValuesChange}
              compact
              alwaysOpenFieldKeys={categoryKey ? ALWAYS_OPEN_FILTERS[categoryKey] : undefined}
              displayNameOverrides={
                !en && categoryKey ? KA_FILTER_NAME_OVERRIDES[categoryKey] : undefined
              }
            />
          </aside>

          <div className={styles.productList}>
            {headerNote}
            {hiddenBySameModel > 0 && (
              <div className={styles.stockFilterNotice} role="status">
                {en
                  ? "Only the selected memory kit is shown — one memory model per computer"
                  : "ნაჩვენებია მხოლოდ არჩეული ოპერატიული — ერთ კომპიუტერში ერთი მოდელი"}
              </div>
            )}
            {selectionHints.includes("no_cpu_in_selection") && (
              <div className={styles.stockFilterNotice} role="status">
                {en
                  ? "All motherboards are shown — select a processor to check socket compatibility"
                  : "ნაჩვენებია ყველა დედა დაფა — პროცესორი ჯერ არ არის არჩეული"}
              </div>
            )}
            {hiddenByCompatibility > 0 && (
              <div className={styles.compatibilityFilterNotice}>
                <span>
                  {en
                    ? `Showing ${totalCount} — ${hiddenByCompatibility} more do not fit your selection`
                    : `ნაჩვენებია ${totalCount} — კიდევ ${hiddenByCompatibility} არ ჯდება თქვენს არჩევანთან`}
                </span>
                <button type="button" onClick={onClearCompatibilityFilter}>
                  {en ? "Clear filter" : "ფილტრის მოხსნა"}
                </button>
              </div>
            )}
            {hiddenByStock > 0 && (
              <div className={styles.stockFilterNotice}>
                {en
                  ? `${hiddenByStock} products are hidden by the stock filter`
                  : `მარაგის ფილტრით დამალულია ${hiddenByStock} პროდუქტი`}
              </div>
            )}
            {ports.length > 0 && (
              <div className={styles.portUsageList}>
                {ports.map((port) => (
                  <div key={port.port} className={styles.portUsageRow}>
                    <span>{configuratorPortLabel(port.port, en)}</span>
                    <strong>
                      {port.used}/{port.capacity == null ? (en ? "unknown" : "უცნობია") : port.capacity}
                    </strong>
                    {port.capacity != null && (
                      <i aria-hidden="true"><b style={{ width: `${Math.min(100, (port.used / Math.max(1, port.capacity)) * 100)}%` }} /></i>
                    )}
                  </div>
                ))}
              </div>
            )}
            {loading ? (
              <AtHomeLoader variant="section" />
            ) : error ? (
              <div className={styles.productLoadError} role="alert">
                <span>{error}</span>
                <button type="button" onClick={onRetry}>
                  {en ? "Try again" : "თავიდან ცდა"}
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className={styles.emptyProducts}>
                {en ? "No matching products found" : "შესაბამისი პროდუქტი ვერ მოიძებნა"}
              </div>
            ) : (
              filteredProducts.map((product) => {
                const isSelected = Boolean(getSelectedProduct(product.id));
                const quantity = getQuantity(product);
                const rowTotal = product.price * quantity;
                const compatibilityError = compatibilityErrors[product.id];
                const isChecking = checkingProductId === product.id;

                return (
                  <div
                    key={product.id}
                    className={`${styles.productRow} ${
                      isSelected ? styles.productRowSelected : ""
                    }`}
                  >
                    {product.slug ? (
                      <Link
                        href={`/products/search/${encodeURIComponent(product.slug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.productImageLink}
                        aria-label={en ? `View ${product.title}` : `${product.title} — დათვალიერება`}
                      >
                        <ProductThumb src={product.image} alt="" />
                      </Link>
                    ) : (
                      <ProductThumb src={product.image} alt={product.title} />
                    )}

                    <div className={styles.productInfo}>
                      <h3>
                        {product.slug ? (
                          <Link
                            href={`/products/search/${encodeURIComponent(product.slug)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span>{product.title}</span>
                            <i aria-hidden="true">↗</i>
                          </Link>
                        ) : product.title}
                      </h3>

                      <ul>
                        {product.specs.map((spec) => (
                          <li key={`${product.id}-${spec.label}`}>
                            <span>{en ? EN_SPEC_LABELS[spec.label] ?? spec.label : spec.label}</span>
                            <strong>{spec.value}</strong>
                          </li>
                        ))}
                      </ul>

                      {product.compatibilityStatus === "unknown" && (
                        <div className={styles.compatibilityUnknown}>
                          {en ? "Compatibility could not be checked" : "თავსებადობა ვერ შემოწმდა"}
                        </div>
                      )}

                      {compatibilityError && (
                        <div className={styles.productCompatibilityError}>
                          <strong>{en ? "✕ Not compatible" : "✕ არ არის თავსებადი"}</strong>
                          <span>{compatibilityError}</span>
                        </div>
                      )}
                    </div>

                    <div className={styles.productAction}>
                      {typeof product.discountPercent === "number" && Number.isFinite(product.discountPercent) && product.discountPercent > 0 && <small>-{product.discountPercent}%</small>}
                      <strong>{rowTotal} ₾</strong>
                      {product.compareAtPrice != null && product.compareAtPrice > product.price && (
                        <del>{(product.compareAtPrice * quantity).toFixed(2)} ₾</del>
                      )}
                      {product.promotionLabel && <small>{product.promotionLabel}</small>}

                      {product.priceDelta != null && Math.abs(product.priceDelta) >= 0.005 && (
                        <div className={product.priceDelta < 0 ? styles.negativeDelta : styles.positiveDelta}>
                          <span className={styles.deltaBadge}>
                            {product.priceDelta > 0 ? "+" : "−"}{Math.abs(product.priceDelta).toFixed(2)} ₾
                          </span>
                        </div>
                      )}

                      <label>
                        {en ? "Quantity" : "რაოდენობა"}
                        <input
                          type="number"
                          min="1"
                          max={product.stock}
                          value={quantity}
                          onChange={(event) =>
                            handleQuantityChange(product, event.target.value)
                          }
                        />
                      </label>

                      <div className={styles.stockInfo}>
                        <small>
                          {product.stock <= 0
                            ? (en ? "Out of stock" : "მარაგში არ არის")
                            : (en ? `In stock: ${product.stock} units` : `მარაგშია: ${product.stock} ერთეული`)}
                        </small>

                      </div>

                      {isSelected && (canAddMore || addMode === "full") && (
                        <button
                          type="button"
                          disabled={addMode === "full" || isChecking}
                          onClick={() => handleAddSame(product)}
                        >
                          {addMode === "full" ? fullLabel : addMoreLabel}
                        </button>
                      )}

                      <button
                        type="button"
                        className={isSelected ? styles.removeProductBtn : ""}
                        disabled={isChecking || (!isSelected && (product.stock <= 0 || addMode === "full"))}
                        onClick={() => handleSelect(product, quantity)}
                      >
                        {isChecking
                          ? en ? "Checking..." : "მოწმდება..."
                          : isSelected
                            ? en ? "Remove" : "წაშლა"
                            : newProductLabel()}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
