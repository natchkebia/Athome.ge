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

/** #23: an added part (sent as a swap with `add: true`), with what the UI needs to list it. */
type AddedPart = { componentProductId: number; quantity: number; slot: string; name: string; slug?: string | null };

const sameSlot = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** Replacements + additions in the one `swaps` array the quote and the cart take. */
function combineSwaps(replacements: PrebuiltSwap[], added: AddedPart[]): PrebuiltSwap[] {
  return [
    ...replacements,
    ...added.map(({ componentProductId, quantity }) => ({ componentProductId, add: true, quantity: Math.min(8, Math.max(1, quantity)) })),
  ];
}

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
  const { cart, addToCart, refreshCart, replaceCartConfiguration, syncConfiguredLineInfo } = useCommerce();
  const [base, setBase] = useState<PrebuiltConfiguration | null>(null);
  const [quote, setQuote] = useState<PrebuiltQuote | null>(null);
  const [swapsBySlot, setSwapsBySlot] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<AddedPart[]>([]);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"swap" | "add">("swap");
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
        const savedAdditions = configured.swaps.filter((swap) => swap.add);
        const addedIds = new Set(savedAdditions.map((swap) => swap.componentProductId));
        void quotePrebuiltConfiguration(productId, configured.swaps).then((savedQuote) => {
          if (!active) return;
          setQuote(savedQuote);
          // 2026-12-08: the saved quote is the cart line's — a swapped case changes its image (guest cart only).
          syncConfiguredLineInfo(productId, savedQuote);
          setAdded(savedAdditions.map((swap) => {
            const part = savedQuote.parts.find((item) => item.productId === swap.componentProductId);
            return { componentProductId: swap.componentProductId, quantity: swap.quantity ?? 1, slot: part?.slot ?? "", name: part?.productName ?? `#${swap.componentProductId}`, slug: part?.slug };
          }));
          const baseIds = new Set(result.parts.map((part) => part.productId));
          const next: Record<string, number> = {};
          savedQuote.parts.forEach((part) => { if (!baseIds.has(part.productId) && !addedIds.has(part.productId)) next[part.slot] = part.productId; });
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
  }, [cart.items, productId, syncConfiguredLineInfo]);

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
  const allSwaps = useMemo(() => combineSwaps(swaps, added), [added, swaps]);
  // #23: addable slots come from GET prebuilt → addableSlots (incl. slots not in the build yet);
  // parts[].canAdd only adds slots an older payload might miss.
  const addableSlots = useMemo(() => {
    const result: string[] = [];
    const push = (slot: string) => { if (slot && !result.some((item) => sameSlot(item, slot))) result.push(slot); };
    (base?.addableSlots ?? []).forEach(push);
    (base?.parts ?? []).forEach((part) => { if (part.canAdd) push(part.slot); });
    (quote?.parts ?? []).forEach((part) => { if (part.canAdd) push(part.slot); });
    return result;
  }, [base?.addableSlots, base?.parts, quote?.parts]);
  const isAddable = (slot: string) => addableSlots.some((item) => sameSlot(item, slot));
  const emptyAddableSlots = addableSlots.filter((slot) => !parts.some((part) => sameSlot(part.slot, slot)));

  const openOptions = useCallback(async (part: Pick<PrebuiltPart, "slot" | "productName" | "slug">, mode: "swap" | "add" = "swap") => {
    setMessage("");
    setModalMode(mode);
    setOpenSlot(part.slot);
    setCurrentPart(mode === "swap" ? { name: part.productName, slug: part.slug } : null);
    setLoadingOptions(true);
    setAllOptions([]);
    setOptions([]);
    setBrands([]);
    setFilters([]);
    setInitialFacets(null);
    setFilterValues(EMPTY_FILTERS);
    try {
      const result = await getAllPrebuiltSlotOptions(productId, part.slot, mode === "add" ? { add: true } : {});
      setHidden(result.hiddenByCompatibility ?? 0);
      if (mode === "swap") {
        setCurrentPart({
          name: result.currentName || part.productName,
          slug: result.currentSlug !== undefined ? result.currentSlug : part.slug,
        });
      }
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
        add: modalMode === "add",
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
  }, [allOptions, filterValues, initialFacets, modalMode, openSlot, productId]);

  useEffect(() => {
    if (!requestedSlot || autoOpenedSlot.current === requestedSlot || parts.length === 0) return;
    const target = parts.find((part) => part.slot.toLocaleLowerCase() === requestedSlot.toLocaleLowerCase());
    if (!target) return;
    autoOpenedSlot.current = requestedSlot;
    void openOptions(target);
  }, [openOptions, parts, requestedSlot]);

  const blockingText = (result: PrebuiltQuote) => result.blockingIssues
    .map((issue) => issue.message ?? issue.detail ?? issue.ruleCode)
    .filter(Boolean)
    .join(" ");

  /** #23: every change is re-quoted; a blocked addition is not kept. */
  const applyAdditions = async (nextAdded: AddedPart[]): Promise<ProductSelectionResult> => {
    const nextSwaps = combineSwaps(swaps, nextAdded);
    try {
      setBusy(true);
      const result = await quotePrebuiltConfiguration(productId, nextSwaps);
      if ((result.blockingIssues ?? []).length > 0) {
        return { allowed: false, message: blockingText(result) || (en ? "This part cannot be added." : "ამ ნაწილის დამატება შეუძლებელია.") };
      }
      setAdded(nextAdded);
      setQuote(result);
      setOpenSlot(null);
      if (editingCart) {
        await replaceCartConfiguration(productId, nextSwaps, {
          price: result.price,
          parts: result.parts.map((part) => ({ productId: part.productId, name: part.productName, quantity: part.quantity, thumbnailUrl: part.thumbnailUrl, slug: part.slug })),
          name: result.name,
          imageUrl: result.imageUrl,
          slug: result.slug,
        });
        setMessage(en ? "The cart configuration was updated." : "კალათაში კონფიგურაცია განახლდა.");
      }
      return { allowed: true };
    } catch (error) {
      return { allowed: false, message: error instanceof Error ? error.message : (en ? "This part cannot be added." : "ამ ნაწილის დამატება შეუძლებელია.") };
    } finally {
      setBusy(false);
    }
  };

  const removeAddition = async (componentProductId: number) => {
    const result = await applyAdditions(added.filter((item) => item.componentProductId !== componentProductId));
    if (!result.allowed && result.message) setMessage(result.message);
  };

  const chooseOption = async (product: ConfiguratorProduct): Promise<ProductSelectionResult> => {
    if (!openSlot) return { allowed: false };
    if (modalMode === "add") {
      const existing = added.find((item) => item.componentProductId === product.id);
      const nextAdded = existing
        ? added.map((item) => item.componentProductId === product.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...added, { componentProductId: product.id, quantity: 1, slot: openSlot, name: product.title, slug: product.slug }];
      return applyAdditions(nextAdded);
    }
    const replacedPartProductId = parts.find((part) => part.slot === openSlot)?.productId;
    const next = { ...swapsBySlot, [openSlot]: product.id };
    const nextSwaps = combineSwaps(Object.values(next).map((componentProductId) => ({ componentProductId })), added);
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
          name: result.name,
          imageUrl: result.imageUrl,
          slug: result.slug,
          parts: result.parts.map((part) => ({
            productId: part.productId,
            name: part.productName,
            quantity: part.quantity,
            thumbnailUrl: part.thumbnailUrl,
            slug: part.slug,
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
    if (!base || allSwaps.length === 0 || (quote?.blockingIssues.length ?? 0) > 0) return;
    const existing = cart.items.some((item) => item.productId === productId);
    if (existing && !window.confirm(en ? "This will replace the configuration already in your cart. Continue?" : "კალათაში არსებული ამ კომპიუტერის კონფიგურაცია ჩანაცვლდება. გავაგრძელოთ?")) return;
    setBusy(true);
    try {
      // 2026-12-08: the guest cart line shows the machine (name, image, link) — never the list of parts.
      cacheProductInfo({
        productId,
        productName: quote?.name || base.name,
        imageUrl: quote?.imageUrl || base.imageUrl || undefined,
        slug: quote?.slug || base.slug || undefined,
        sellingPrice: quote?.price ?? base.basePrice,
        isInStock: (quote?.buildableUnits ?? base.buildableUnits) > 0,
      });
      await addToCart(productId, 1, allSwaps);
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
      return [{ slot, name: after.productName, slug: after.slug, delta, additionId: null as number | null }];
    }).concat(added.map((item) => {
      // Delta of an addition: its line from the quote (price is never summed by hand).
      const line = quote.parts.find((part) => part.productId === item.componentProductId && !base.parts.some((basePart) => basePart.productId === part.productId));
      return {
        slot: item.slot,
        name: item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name,
        slug: item.slug,
        delta: line ? line.unitPrice * item.quantity : 0,
        additionId: item.componentProductId as number | null,
      };
    }));
  }, [added, base, quote, swapsBySlot]);

  if (!base || base.parts.length === 0) return null;
  const blocking = quote?.blockingIssues ?? [];
  const bounds = priceBoundsOf(allOptions);
  const showCartBar = !editingCart && allSwaps.length > 0;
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
        {isAddable(part.slot) && parts.findIndex((item) => item.slot === part.slot) === index && (
          <button type="button" className={pp.swapButton} onClick={() => void openOptions(part, "add")}>
            <span aria-hidden="true">+</span> {en ? "Add" : "დამატება"}
          </button>
        )}
      </li>;
    })}
    {emptyAddableSlots.map((slot) => <li key={`empty-${slot}`} className={`${pp.buildItem} ${pp.buildItemEmpty}`}>
      <span className={`${pp.buildThumb} ${pp.buildThumbEmpty}`}>
        <svg className={pp.icon} width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d={SLOT_ICON_PATHS[slot.toLocaleLowerCase()] ?? DEFAULT_SLOT_ICON} /></svg>
      </span>
      <div className={pp.buildSlot}><span>{slotCode(slot)}</span><span>{configuratorSlotLabel(slot, en)}</span></div>
      <div className={pp.buildName}><small>{en ? "Empty slot" : "ცარიელი სლოტი"}</small></div>
      <button type="button" className={pp.swapButton} onClick={() => void openOptions({ slot, productName: "", slug: null }, "add")}>
        <span aria-hidden="true">+</span> {en ? "Add" : "დამატება"}
      </button>
    </li>)}
    </ul>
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
          {changes.map((change) => <li key={change.additionId ? `add-${change.additionId}` : change.slot}>
            <small>{change.additionId ? `+ ${configuratorSlotLabel(change.slot, en)}` : configuratorSlotLabel(change.slot, en)}</small>
            {change.slug
              ? <a href={partHref(change.slug)} target="_blank" rel="noopener noreferrer">{change.name}</a>
              : <span>{change.name}</span>}
            <b className={change.delta > 0 ? styles.prebuiltDeltaUp : change.delta < 0 ? styles.prebuiltDeltaDown : ""}>{formatDelta(change.delta)}</b>
            {change.additionId != null && <button type="button" className={pp.addRemove} disabled={busy} aria-label={en ? `Remove ${change.name}` : `${change.name} — წაშლა`} onClick={() => void removeAddition(change.additionId as number)}>×</button>}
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
    {openSlot && <ConfiguratorProductModal categoryKey={categoryForSlot(openSlot)} title={modalMode === "add"
      ? (en ? `Add ${configuratorSlotLabel(openSlot, en).toLowerCase()}` : `${configuratorSlotLabel(openSlot, en)} — დამატება`)
      : (en ? `Change ${configuratorSlotLabel(openSlot, en).toLowerCase()}` : `${configuratorSlotLabel(openSlot, en)} — ნაწილის შეცვლა`)} products={options} loading={loadingOptions || filteringOptions || busy} selectedProducts={[]} onClose={() => setOpenSlot(null)} onSelect={chooseOption} onUpdateQuantity={() => {}} brands={brands} filters={filters} filterValues={filterValues} priceBounds={bounds} onFilterValuesChange={setFilterValues} hiddenByCompatibility={hidden} totalCount={options.length}
      headerNote={currentPart && <div className={styles.prebuiltCurrentPart}>
        <span>{en ? "Current part:" : "მიმდინარე ნაწილი:"}</span>
        {currentPart.slug
          ? <a href={partHref(currentPart.slug)} target="_blank" rel="noopener noreferrer">{currentPart.name} ↗</a>
          : <strong>{currentPart.name}</strong>}
      </div>}
    />}
  </section>;
}
