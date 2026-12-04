"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ConfiguratorProductModal, { type ProductSelectionResult } from "@/components/configurator/ConfiguratorProductModal";
import type { ConfiguratorCategoryKey, ConfiguratorProduct, SelectedConfiguratorProduct } from "@/components/configurator/configuratorTypes";
import type { DynamicFilterValues } from "@/components/products/DynamicProductFilter";
import { useCommerce } from "@/contexts/CommerceContext";
import {
  configuratorSlotLabel,
  getConfiguratorSlotProducts,
  type ConfiguratorBrandFacet,
  type ConfiguratorSlot,
} from "@/lib/api/configurator";
import type { StorefrontCategoryFilter } from "@/lib/api/storefront";
import { cacheProductInfo } from "@/lib/commerce/guestStore";
import { resolveStockShortfallPart } from "@/lib/commerce/stockShortfall";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import {
  getAllPrebuiltSlotOptions,
  getPrebuiltConfiguration,
  type PrebuiltOptionsResponse,
  quotePrebuiltConfiguration,
  type PrebuiltConfiguration,
  type PrebuiltPart,
  type PrebuiltQuote,
  type PrebuiltSwap,
} from "@/lib/api/prebuilt";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { printConfiguration } from "@/lib/configurator/printConfiguration";
import { img, imgSrcset } from "@/lib/media/img";
import Link from "next/link";
import styles from "./ProductDetail.module.scss";
import pp from "./ProductPage.module.scss";

// F1: part pages open in a new tab so the shopper's swaps are not lost.
const partHref = (slug: string) => `/products/search/${encodeURIComponent(slug)}`;

function formatGel(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded.toLocaleString("en-US", { maximumFractionDigits: 2 }).replace(/,/g, " ")} ₾`;
}

function formatDelta(value: number) {
  if (Math.abs(value) < 0.005) return "0 ₾";
  return `${value > 0 ? "+" : "−"}${formatGel(Math.abs(value))}`;
}

function PartName({ name, slug }: { name: string; slug?: string | null }) {
  if (!slug) return <strong>{name}</strong>;
  return (
    <a href={partHref(slug)} target="_blank" rel="noopener noreferrer">
      {name} <span aria-hidden="true">↗</span>
    </a>
  );
}

// Short slot codes shown above the slot name (design: "CPU / პროცესორი").
const SLOT_CODES: Record<string, string> = {
  cpu: "CPU", gpu: "GPU", motherboard: "MB", ram: "RAM", psu: "PSU", case: "CASE",
  storagessd: "SSD", storagehdd: "HDD", storagedrive: "M.2", cpuaircooler: "COOLER",
  cpucooler: "COOLER", liquidcooler: "AIO", casefan: "FAN",
};
const slotCode = (slot: string) => SLOT_CODES[slot.toLocaleLowerCase()] ?? slot.toUpperCase();

// Icons for parts that have no photo (design: storage / power placeholders).
const SLOT_ICON_PATHS: Record<string, string> = {
  storagessd: "M22 12H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zM6 16h.01M10 16h.01",
  storagehdd: "M22 12H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zM6 16h.01M10 16h.01",
  storagedrive: "M22 12H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zM6 16h.01M10 16h.01",
  psu: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
};
const DEFAULT_SLOT_ICON = "M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM9 9h6v6H9z";

const EMPTY_FILTERS: DynamicFilterValues = { price: [0, 0], brandSlugs: [], inStockOnly: true, attributes: {}, ranges: {} };
const SLOT_CATEGORY: Record<string, ConfiguratorCategoryKey> = {
  cpu: "processor", motherboard: "motherboard", ram: "ram", gpu: "gpu", psu: "psu",
  case: "case", cpuaircooler: "cooler", cpucooler: "cooler", liquidcooler: "liquidCooler",
  storagessd: "storage", storagehdd: "drive", storagedrive: "storageDrive", casefan: "caseFan",
};

const categoryForSlot = (slot: string) => SLOT_CATEGORY[slot.toLocaleLowerCase()] ?? `backend:${slot}`;
const backendSlotForPart = (slot: string): ConfiguratorSlot | null => {
  const normalized = slot.toLocaleLowerCase();
  const match = ({
    cpu: "cpu", motherboard: "motherboard", ram: "ram", gpu: "gpu", psu: "psu",
    case: "case", cpuaircooler: "cpuCooler", cpucooler: "cpuCooler",
    liquidcooler: "liquidCooler", storagedrive: "storageDrive",
    storagessd: "storageSsd", storagehdd: "storageHdd", casefan: "caseFan",
  } as Record<string, ConfiguratorSlot>)[normalized];
  return match ?? null;
};

type Props = {
  productId: number;
  onConfiguredPrice?: (price: number | null) => void;
  onQuotedPartsChange?: (parts: PrebuiltPart[] | null) => void;
};

function mapPrebuiltOptions(result: PrebuiltOptionsResponse, slot: string): ConfiguratorProduct[] {
  return result.options.map(({ product, priceDelta, newPrice }) => ({
    id: product.id,
    category: categoryForSlot(slot),
    title: product.name ?? "",
    slug: product.slug ?? undefined,
    image: normalizeMediaUrl(product.thumbnailUrl ?? undefined) || "/images/case.webp",
    price: product.effectivePrice,
    stock: Math.max(0, product.stockQuantity ?? 0),
    stockStatus: product.stockStatus ?? undefined,
    hasOwnStock: product.hasOwnStock ?? undefined,
    compatibilityStatus: product.compatibilityStatus ?? undefined,
    specs: (product.keySpecs ?? []).map((spec) => ({ label: spec.label ?? "", value: spec.value ?? "" })),
    priceDelta,
    configuredPrice: newPrice,
  }));
}

function priceBoundsOf(items: ConfiguratorProduct[]): [number, number] {
  return items.length
    ? [Math.floor(Math.min(...items.map((item) => item.price))), Math.ceil(Math.max(...items.map((item) => item.price)))]
    : [0, 0];
}

/** Price limits worth sending: only a bound the user actually moved inside the list's range. */
function priceQuery(price: [number, number], bounds: [number, number]) {
  const [minimum, maximum] = price;
  return {
    minPrice: minimum > 0 && minimum > bounds[0] ? minimum : undefined,
    maxPrice: maximum > 0 && maximum < bounds[1] ? maximum : undefined,
  };
}

function hasActiveFilters(values: DynamicFilterValues, bounds: [number, number]) {
  const price = priceQuery(values.price, bounds);
  return values.brandSlugs.length > 0 ||
    Object.values(values.attributes).some((items) => items.length > 0) ||
    Object.values(values.ranges).some((range) => range.length > 0) ||
    price.minPrice !== undefined || price.maxPrice !== undefined;
}

export default function PrebuiltConfigurator({ productId, onConfiguredPrice, onQuotedPartsChange }: Props) {
  const en = useStorefrontLocale() === "en";
  const router = useRouter();
  const searchParams = useSearchParams();
  const editingCart = searchParams.get("editingCart") === "1";
  const requestedSlot = searchParams.get("slot");
  const autoOpenedSlot = useRef<string | null>(null);
  const { cart, addToCart, refreshCart, replaceCartConfiguration } = useCommerce();
  const [base, setBase] = useState<PrebuiltConfiguration | null>(null);
  const [quote, setQuote] = useState<PrebuiltQuote | null>(null);
  const [swapsBySlot, setSwapsBySlot] = useState<Record<string, number>>({});
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [currentPart, setCurrentPart] = useState<{ name: string; slug?: string | null } | null>(null);
  const [allOptions, setAllOptions] = useState<ConfiguratorProduct[]>([]);
  const [options, setOptions] = useState<ConfiguratorProduct[]>([]);
  const [brands, setBrands] = useState<ConfiguratorBrandFacet[]>([]);
  const [filters, setFilters] = useState<StorefrontCategoryFilter[]>([]);
  // Facets of the unfiltered list from the prebuilt options endpoint; null → older backend
  // without facets, so the configurator slot endpoint is used for them instead.
  const [initialFacets, setInitialFacets] = useState<{ brands: ConfiguratorBrandFacet[]; filters: StorefrontCategoryFilter[] } | null>(null);
  const [hidden, setHidden] = useState(0);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [filteringOptions, setFilteringOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [message, setMessage] = useState("");
  const [filterValues, setFilterValues] = useState(EMPTY_FILTERS);

  useEffect(() => {
    let active = true;
    getPrebuiltConfiguration(productId).then((result) => {
      if (!active) return;
      setBase(result);
      const configured = cart.items.find((item) => item.productId === productId && item.isConfigured);
      if (configured?.swaps?.length) {
        void quotePrebuiltConfiguration(productId, configured.swaps).then((savedQuote) => {
          if (!active) return;
          setQuote(savedQuote);
          const baseIds = new Set(result.parts.map((part) => part.productId));
          const next: Record<string, number> = {};
          savedQuote.parts.forEach((part) => { if (!baseIds.has(part.productId)) next[part.slot] = part.productId; });
          setSwapsBySlot(next);
        });
        return;
      }
      if (configured?.configuredParts?.length) {
        const baseIds = new Set(result.parts.map((part) => part.productId));
        const existingSwaps = configured.configuredParts
          .filter((part) => !baseIds.has(part.productId))
          .map((part) => ({ componentProductId: part.productId }));
        if (existingSwaps.length) {
          void quotePrebuiltConfiguration(productId, existingSwaps).then((savedQuote) => {
            if (!active) return;
            setQuote(savedQuote);
            const next: Record<string, number> = {};
            savedQuote.parts.forEach((part) => { if (!baseIds.has(part.productId)) next[part.slot] = part.productId; });
            setSwapsBySlot(next);
          });
        }
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [cart.items, productId]);

  useEffect(() => onConfiguredPrice?.(quote?.price ?? null), [onConfiguredPrice, quote?.price]);
  useEffect(() => {
    onQuotedPartsChange?.(quote?.parts ?? null);
  }, [onQuotedPartsChange, quote?.parts]);

  useEffect(() => () => onQuotedPartsChange?.(null), [onQuotedPartsChange]);

  const parts = useMemo(() => quote?.parts ?? base?.parts ?? [], [base?.parts, quote?.parts]);
  const swaps = useMemo<PrebuiltSwap[]>(
    () => Object.values(swapsBySlot).map((componentProductId) => ({ componentProductId })),
    [swapsBySlot],
  );

  const openOptions = useCallback(async (part: PrebuiltPart) => {
    setMessage("");
    setOpenSlot(part.slot);
    setCurrentPart({ name: part.productName, slug: part.slug });
    setLoadingOptions(true);
    setAllOptions([]);
    setOptions([]);
    setBrands([]);
    setFilters([]);
    setInitialFacets(null);
    setFilterValues(EMPTY_FILTERS);
    try {
      const result = await getAllPrebuiltSlotOptions(productId, part.slot);
      setHidden(result.hiddenByCompatibility ?? 0);
      setCurrentPart({
        name: result.currentName || part.productName,
        slug: result.currentSlug !== undefined ? result.currentSlug : part.slug,
      });
      const mapped = mapPrebuiltOptions(result, part.slot);
      if (Array.isArray(result.filters)) {
        const facets = { brands: result.brands ?? [], filters: result.filters };
        setInitialFacets(facets);
        setBrands(facets.brands);
        setFilters(facets.filters);
      }
      setAllOptions(mapped);
      setOptions(mapped);
    } finally { setLoadingOptions(false); }
  }, [productId]);

  useEffect(() => {
    if (!openSlot || allOptions.length === 0) return;
    let active = true;

    if (initialFacets) {
      // Backend facets: options and counts come from the prebuilt endpoint and only
      // cover parts compatible with this build. Re-fetched on every filter change.
      const bounds = priceBoundsOf(allOptions);
      if (!hasActiveFilters(filterValues, bounds)) {
        setOptions(allOptions);
        setBrands(initialFacets.brands);
        setFilters(initialFacets.filters);
        setFilteringOptions(false);
        return;
      }
      setFilteringOptions(true);
      void getAllPrebuiltSlotOptions(productId, openSlot, {
        brandSlugs: filterValues.brandSlugs,
        ...priceQuery(filterValues.price, bounds),
        attributes: filterValues.attributes,
        ranges: filterValues.ranges,
      }).then((result) => {
        if (!active) return;
        setOptions(mapPrebuiltOptions(result, openSlot));
        setBrands(result.brands ?? []);
        setFilters(result.filters ?? []);
      }).catch(() => {
        if (active) setOptions(allOptions);
      }).finally(() => {
        if (active) setFilteringOptions(false);
      });
      return () => { active = false; };
    }

    // Older backend (no facets on the prebuilt endpoint): facets from the configurator
    // slot endpoint, intersected with the compatible options list.
    const backendSlot = backendSlotForPart(openSlot);
    if (!backendSlot) return;
    setFilteringOptions(true);
    const [minimum, maximum] = filterValues.price;
    void getConfiguratorSlotProducts(backendSlot, {
      brandSlugs: filterValues.brandSlugs,
      minPrice: minimum > 0 ? minimum : undefined,
      maxPrice: maximum > 0 ? maximum : undefined,
      attributes: filterValues.attributes,
      ranges: filterValues.ranges,
      inStockOnly: true,
      pageSize: 1000,
    }).then((result) => {
      if (!active) return;
      const visibleIds = new Set(result.items.map((item) => item.id));
      setOptions(allOptions.filter((option) => visibleIds.has(option.id)));
      setBrands(result.brands);
      setFilters(result.filters);
    }).catch(() => {
      if (active) setOptions(allOptions);
    }).finally(() => {
      if (active) setFilteringOptions(false);
    });

    return () => { active = false; };
  }, [allOptions, filterValues, initialFacets, openSlot, productId]);

  useEffect(() => {
    if (!requestedSlot || autoOpenedSlot.current === requestedSlot || parts.length === 0) return;
    const target = parts.find((part) => part.slot.toLocaleLowerCase() === requestedSlot.toLocaleLowerCase());
    if (!target) return;
    autoOpenedSlot.current = requestedSlot;
    void openOptions(target);
  }, [openOptions, parts, requestedSlot]);

  const chooseOption = async (product: ConfiguratorProduct): Promise<ProductSelectionResult> => {
    if (!openSlot) return { allowed: false };
    const replacedPartProductId = parts.find((part) => part.slot === openSlot)?.productId;
    const next = { ...swapsBySlot, [openSlot]: product.id };
    const nextSwaps = Object.values(next).map((componentProductId) => ({ componentProductId }));
    try {
      const result = await quotePrebuiltConfiguration(productId, nextSwaps);
      if ((result.blockingIssues ?? []).length > 0) {
        setQuote(result);
        return {
          allowed: false,
          message: result.blockingIssues
            .map((issue) => issue.message ?? issue.detail ?? issue.ruleCode)
            .filter(Boolean)
            .join(" "),
        };
      }
      setSwapsBySlot(next);
      setQuote(result);
      setOpenSlot(null);
      if (editingCart) {
        setBusy(true);
        await replaceCartConfiguration(productId, nextSwaps, {
          price: result.price,
          parts: result.parts.map((part) => ({
            productId: part.productId,
            name: part.productName,
            quantity: part.quantity,
          })),
        });
        if (replacedPartProductId) resolveStockShortfallPart(productId, replacedPartProductId);
        setMessage(en ? "The cart configuration was updated." : "კალათაში კონფიგურაცია განახლდა.");
        router.push("/basket");
      }
      return { allowed: true };
    } catch (error) {
      return { allowed: false, message: error instanceof Error ? error.message : (en ? "This part cannot be selected." : "ამ ნაწილის არჩევა შეუძლებელია.") };
    } finally {
      if (editingCart) setBusy(false);
    }
  };

  const addConfigured = async () => {
    if (!base || swaps.length === 0 || (quote?.blockingIssues.length ?? 0) > 0) return;
    const existing = cart.items.some((item) => item.productId === productId);
    if (existing && !window.confirm(en ? "This will replace the configuration already in your cart. Continue?" : "კალათაში არსებული ამ კომპიუტერის კონფიგურაცია ჩანაცვლდება. გავაგრძელოთ?")) return;
    setBusy(true);
    try {
      cacheProductInfo({
        productId,
        productName: quote?.parts.map((part) => part.productName).join(" / ") || base.name,
        sellingPrice: quote?.price ?? base.basePrice,
        isInStock: (quote?.buildableUnits ?? base.buildableUnits) > 0,
      });
      await addToCart(productId, 1, swaps);
      await refreshCart();
      setMessage(en ? "Configured PC added to cart." : "შეცვლილი კონფიგურაცია კალათაში დაემატა.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : (en ? "Could not add the configuration." : "კონფიგურაციის დამატება ვერ მოხერხდა."));
    } finally { setBusy(false); }
  };

  const downloadInvoice = async () => {
    if (parts.length === 0 || blocking.length > 0) return;
    setDownloadingInvoice(true);
    try {
      const selectedProducts = parts.reduce<Record<string, SelectedConfiguratorProduct[]>>((result, part) => {
        const category = categoryForSlot(part.slot);
        const item: SelectedConfiguratorProduct = {
          id: part.productId,
          category,
          title: part.productName,
          image: normalizeMediaUrl(part.thumbnailUrl ?? undefined) || "/images/case.webp",
          price: part.unitPrice,
          stock: Math.max(0, part.available),
          specs: [],
          quantity: part.quantity,
        };
        result[category] = [...(result[category] ?? []), item];
        return result;
      }, {});
      await printConfiguration(selectedProducts, en ? "en" : "ka");
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const changes = useMemo(() => {
    if (!base || !quote) return [];
    return Object.keys(swapsBySlot).flatMap((slot) => {
      const before = base.parts.find((part) => part.slot === slot);
      const after = quote.parts.find((part) => part.slot === slot);
      if (!after) return [];
      const delta = after.unitPrice * after.quantity - (before ? before.unitPrice * before.quantity : 0);
      return [{ slot, name: after.productName, slug: after.slug, delta }];
    });
  }, [base, quote, swapsBySlot]);

  if (!base || base.parts.length === 0) return null;
  const blocking = quote?.blockingIssues ?? [];
  const bounds = priceBoundsOf(allOptions);
  const showCartBar = !editingCart && swaps.length > 0;
  const totalPrice = quote?.totalPrice ?? quote?.price ?? base.basePrice;
  const totalDelta = quote?.priceDelta ?? changes.reduce((sum, change) => sum + change.delta, 0);
  const outOfStock = Boolean(quote) && (quote?.buildableUnits ?? 0) <= 0;
  const blockingReason = blocking.length > 0
    ? blocking.map((issue) => issue.message ?? issue.detail ?? issue.ruleCode).filter(Boolean).join(" ")
      || (en ? "This configuration cannot be built." : "ეს კონფიგურაცია ვერ იწყობა.")
    : outOfStock
      ? (en ? "Not enough parts in stock for this configuration." : "ამ კონფიგურაციისთვის მარაგში საკმარისი ნაწილი არ არის.")
      : "";
  // Buttons follow documents/add-to-cart-button.html.
  const invoiceButton = (
    <button className={styles.cfgInvoiceButton} type="button" disabled={downloadingInvoice || blocking.length > 0} onClick={() => void downloadInvoice()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 19h16" /></svg>
      {downloadingInvoice ? (en ? "Downloading..." : "იტვირთება...") : (en ? "Download invoice" : "ინვოისის გადმოწერა")}
    </button>
  );

  return <section className={pp.build} id="build">
    <div className={pp.buildMain}>
    {editingCart && (
      <div className={styles.prebuiltEditingNotice} role="status">
        <span aria-hidden="true">↻</span>
        <div>
          <strong>{en ? "Editing the computer in your cart" : "კალათაში არსებული კომპიუტერის ამოცვლა"}</strong>
          <p>{en ? "Choose a component and its replacement. The new configuration will replace the current one in the cart." : "აირჩიეთ კომპონენტი და მისი შემცვლელი — ახალი კონფიგურაცია კალათაში არსებულს ჩაანაცვლებს."}</p>
        </div>
      </div>
    )}
    <div className={pp.sectionHead}>
      <h2>{en ? "Configuration" : "კომპლექტაცია"}</h2>
      <p>{en ? "What's inside this computer" : "რა არის ამ კომპიუტერში"}</p>
    </div>
    <ul className={pp.buildList}>{parts.map((part, index) => {
      const thumb = normalizeMediaUrl(part.thumbnailUrl ?? undefined);
      return <li key={`${part.slot}-${part.productId}-${index}`} className={pp.buildItem}>
        {thumb
          ? <span className={pp.buildThumb}><img src={img(thumb, 100)} srcSet={imgSrcset(thumb, 100) || undefined} loading="lazy" decoding="async" alt="" /></span>
          : <span className={`${pp.buildThumb} ${pp.buildThumbEmpty}`}>
              <svg className={pp.icon} width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d={SLOT_ICON_PATHS[part.slot.toLocaleLowerCase()] ?? DEFAULT_SLOT_ICON} /></svg>
            </span>}
        <div className={pp.buildSlot}><span>{slotCode(part.slot)}</span><span>{configuratorSlotLabel(part.slot, en)}</span></div>
        <div className={pp.buildName}>
          <PartName name={part.productName} slug={part.slug} />
          {part.quantity > 1 && <small>{part.quantity} × {formatGel(part.unitPrice)}</small>}
        </div>
        {part.isSwappable && <button type="button" className={pp.swapButton} onClick={() => void openOptions(part)}>
          <svg className={pp.icon} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3L4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" /></svg>
          {en ? "Change" : "შეცვლა"}
        </button>}
      </li>;
    })}</ul>
    <div className={pp.buildFooter}>
    {blocking.length > 0 && <div className={styles.prebuiltBlocking}><strong>{en ? "This configuration cannot be built" : "ეს კონფიგურაცია ვერ იწყობა"}</strong>{blocking.map((issue, index) => <p key={index}>{issue.message ?? issue.detail ?? issue.ruleCode}</p>)}</div>}
    {message && <p className={styles.prebuiltMessage}>{message}</p>}
    {showCartBar && changes.length > 0 && (
      <div className={styles.prebuiltChanges} aria-label={en ? "Changed parts" : "შეცვლილი ნაწილები"}>
        <div className={styles.prebuiltChangesHead}>
          <strong>{en ? "Changes" : "ცვლილებები"}</strong>
          <span className={totalDelta > 0 ? styles.prebuiltIncrease : totalDelta < 0 ? styles.prebuiltSaving : ""}>{formatDelta(totalDelta)}</span>
        </div>
        <ul>
          {changes.map((change) => <li key={change.slot}>
            <small>{configuratorSlotLabel(change.slot, en)}</small>
            {change.slug
              ? <a href={partHref(change.slug)} target="_blank" rel="noopener noreferrer">{change.name}</a>
              : <span>{change.name}</span>}
            <b className={change.delta > 0 ? styles.prebuiltDeltaUp : change.delta < 0 ? styles.prebuiltDeltaDown : ""}>{formatDelta(change.delta)}</b>
          </li>)}
        </ul>
      </div>
    )}
    <div className={styles.cfgActions}>
      {invoiceButton}
      {showCartBar && (
        <div className={styles.cfgCartWrap}>
          <button className={styles.cfgCartButton} type="button" disabled={busy || !quote || Boolean(blockingReason)} onClick={() => void addConfigured()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.6 12.2a1 1 0 0 0 1 .8h9.5a1 1 0 0 0 1-.8L21 7H6.2" /></svg>
            {busy ? (en ? "Adding..." : "ემატება...") : (en ? "Add configured PC to cart" : "შეცვლილი კონფიგურაციის კალათაში დამატება")}
            <span className={styles.cfgCartPrice}>{formatGel(totalPrice)}</span>
          </button>
          {blockingReason && <p role="status">{blockingReason}</p>}
        </div>
      )}
    </div>
    </div>
    </div>
    <aside className={pp.cta}>
      <p>{en ? "Configurator" : "კონფიგურატორი"}</p>
      <h2>{en ? "Need a different configuration?" : "სხვა კომპლექტაცია გჭირდებათ?"}</h2>
      <p>{en ? "Build your own computer and choose every part yourself." : "ააწყვეთ საკუთარი კომპიუტერი და ნაწილები თავად შეარჩიეთ."}</p>
      <Link href="/configurator">
        {en ? "Open the configurator" : "კონფიგურატორის გახსნა"}
        <svg className={pp.icon} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
    </aside>
    {openSlot && <ConfiguratorProductModal categoryKey={categoryForSlot(openSlot)} title={en ? `Change ${configuratorSlotLabel(openSlot, en).toLowerCase()}` : `${configuratorSlotLabel(openSlot, en)} — ნაწილის შეცვლა`} products={options} loading={loadingOptions || filteringOptions || busy} selectedProducts={[]} onClose={() => setOpenSlot(null)} onSelect={chooseOption} onUpdateQuantity={() => {}} brands={brands} filters={filters} filterValues={filterValues} priceBounds={bounds} onFilterValuesChange={setFilterValues} hiddenByCompatibility={hidden} totalCount={options.length}
      headerNote={currentPart && <div className={styles.prebuiltCurrentPart}>
        <span>{en ? "Current part:" : "მიმდინარე ნაწილი:"}</span>
        {currentPart.slug
          ? <a href={partHref(currentPart.slug)} target="_blank" rel="noopener noreferrer">{currentPart.name} ↗</a>
          : <strong>{currentPart.name}</strong>}
      </div>}
    />}
  </section>;
}
