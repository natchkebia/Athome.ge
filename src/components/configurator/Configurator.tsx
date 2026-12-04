"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "./Configurator.module.scss";
import {
  ConfiguratorCategory,
  ConfiguratorCategoryKey,
  ConfiguratorProduct,
  SelectedConfiguratorProduct,
} from "./configuratorTypes";
import {
  configuratorProducts,
  peripheralCategories,
  systemUnitCategories,
} from "./configuratorData";
import ConfiguratorCategoryCard from "./ConfiguratorCategoryCard";
import ConfiguratorProductModal from "./ConfiguratorProductModal";
import type { ProductSelectionResult } from "./ConfiguratorProductModal";
import ConfiguratorSummary from "./ConfiguratorSummary";
import Breadcrumb from "../ breadcrumb/Breadcrumb";
import { useCommerce } from "@/contexts/CommerceContext";
import { cacheProductInfo } from "@/lib/commerce/guestStore";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import {
  FRONTEND_TO_BACKEND_SLOT,
  PERIPHERAL_SLUGS,
  isAccessorySlot,
  checkConfiguratorBuild,
  getConfiguratorBuild,
  getConfiguratorSlots,
  getConfiguratorSlotProducts,
  saveConfiguratorBuild,
  type ConfiguratorAddMode,
  type ConfiguratorBuildSlot,
  type ConfiguratorBrandFacet,
  type ConfiguratorCheckResult,
  type ConfiguratorIssue,
  type ConfiguratorProductCard,
  type ConfiguratorPortUsage,
  type ConfiguratorProductsResponse,
  type ConfiguratorSlot,
  type ConfiguratorSlotDefinition,
} from "@/lib/api/configurator";
import {
  getAllStorefrontProducts,
  getStorefrontCategoryFilters,
  type StorefrontCategoryFilter,
  type StorefrontProduct,
} from "@/lib/api/storefront";
import type { DynamicFilterValues } from "../products/DynamicProductFilter";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";

function translateCompatibilityIssue(issue: ConfiguratorIssue, en: boolean) {
  const values = (issue.message ?? "").match(/'([^']+)'/g)?.map((value) =>
    value.slice(1, -1),
  );

  switch (issue.ruleCode?.toUpperCase()) {
    case "SOCKET_MISMATCH":
      if (en) return values?.length && values.length >= 2
        ? `Processor socket “${values[0]}” does not match motherboard socket “${values[1]}”.`
        : "The processor and motherboard sockets do not match.";
      return values?.length && values.length >= 2
        ? `პროცესორის სოკეტი „${values[0]}“ დედა დაფის სოკეტს „${values[1]}“ არ ემთხვევა.`
        : "პროცესორისა და დედა დაფის სოკეტები ერთმანეთს არ ემთხვევა.";
    case "MEMORY_TYPE_MISMATCH":
    case "RAM_TYPE_MISMATCH":
      if (en) return values?.length && values.length >= 2
        ? `Memory type “${values[0]}” does not match motherboard type “${values[1]}”.`
        : "The selected memory is not compatible with the motherboard.";
      return values?.length && values.length >= 2
        ? `ოპერატიული მეხსიერების ტიპი „${values[0]}“ დედა დაფის ტიპს „${values[1]}“ არ ემთხვევა.`
        : "ოპერატიული მეხსიერების ტიპი დედა დაფასთან თავსებადი არ არის.";
    case "INSUFFICIENT_PSU_WATTAGE":
    case "PSU_WATTAGE_INSUFFICIENT":
      return en ? "The selected power supply does not provide enough wattage for this configuration." : "არჩეული კვების ბლოკის სიმძლავრე ამ კონფიგურაციისთვის საკმარისი არ არის.";
    case "FORM_FACTOR_MISMATCH":
    case "CASE_FORM_FACTOR_MISMATCH":
      return en ? "The motherboard form factor is not compatible with the selected case." : "დედა დაფის ზომა არჩეულ ქეისში თავსებადი არ არის.";
    case "COOLER_SOCKET_MISMATCH":
      return en ? "The CPU cooler is not compatible with the selected processor socket." : "პროცესორის ქულერი არჩეული პროცესორის სოკეტთან თავსებადი არ არის.";
    case "CPU_COOLER_CONFLICT":
      return en
        ? "A processor needs one cooler. Remove either the air cooler or the liquid cooler."
        : "პროცესორს ერთი გაგრილება სჭირდება. წაშალეთ ჰაერის ან წყლის გაგრილებიდან ერთ-ერთი.";
    case "GPU_LENGTH_EXCEEDS_CASE":
      return en ? "The graphics card is too long for the selected case." : "ვიდეობარათის სიგრძე არჩეული ქეისისთვის ზედმეტად დიდია.";
    case "COOLER_HEIGHT_EXCEEDS_CASE":
      return en ? "The CPU cooler is too tall for the selected case." : "პროცესორის ქულერის სიმაღლე არჩეული ქეისისთვის ზედმეტად დიდია.";
    case "RAM_SLOT_COUNT_EXCEEDED":
      return en ? "This build has more memory modules than the motherboard has slots." : "ამ ბილდში ოპერატიულის მოდულების რაოდენობა აღემატება დედა დაფის სლოტებს.";
    case "RAM_MIXED_MODELS":
      return en
        ? "Use one memory model per computer — add the same kit."
        : "ერთ კომპიუტერში ერთი მოდელის ოპერატიული; დაამატეთ იგივე კიტი.";
    case "SLOT_ACCEPTS_ONE_ONLY":
      return en ? "This slot accepts only one component." : "ამ სლოტში მხოლოდ ერთი კომპონენტის არჩევაა შესაძლებელი.";
    case "STORAGE_M2_SLOTS_EXCEEDED":
      return en ? "This build uses more M.2 drives than the motherboard supports." : "ამ ბილდში M.2 დისკების რაოდენობა აღემატება დედა დაფის M.2 სლოტებს.";
    case "STORAGE_SATA_PORTS_EXCEEDED":
      return en ? "This build uses more SATA drives than the motherboard supports." : "ამ ბილდში SATA დისკების რაოდენობა აღემატება დედა დაფის SATA პორტებს.";
    case "STORAGE_M2_SLOT_MISSING":
      return en ? "The motherboard has no M.2 slot." : "დედაპლატას M.2 სლოტი არ აქვს.";
    case "STORAGE_SATA_PORT_MISSING":
      return en ? "The motherboard has no SATA port." : "დედაპლატას SATA პორტი არ აქვს.";
    case "RAM_CAPACITY_ABOVE_BOARD_MAX":
      return en ? "The motherboard cannot use this build's total memory capacity." : "დედა დაფა ამ ბილდის ოპერატიული მეხსიერების სრულ მოცულობას ვერ გამოიყენებს.";
    case "GPU_POWER_CONNECTOR_ADAPTER":
      return en ? "The card needs 12VHPWR power and will work with the included adapter." : "ბარათს 12VHPWR კვება სჭირდება — იმუშავებს კომპლექტში შემავალი გადამყვანით.";
    case "PSU_BELOW_SYSTEM_DRAW":
      return en ? "The power supply cannot cover the system's measured core draw." : "კვების ბლოკის სიმძლავრე სისტემას არ ჰყოფნის.";
    case "PSU_HEADROOM_LOW":
      return en ? "The power supply has almost no capacity in reserve." : "კვების ბლოკს მარაგი თითქმის არ რჩება.";
    default:
      return en ? "This product is not compatible with the selected components." : "ეს პროდუქტი არჩეულ კომპონენტებთან თავსებადი არ არის.";
  }
}

type SelectedProducts = Partial<
  Record<ConfiguratorCategoryKey, SelectedConfiguratorProduct[]>
>;

type AlertState = {
  type: "warning" | "success";
  message: string;
} | null;

type GuestBuild = {
  token: string;
  name: string;
  expiresAt: string;
};

const GUEST_BUILDS_KEY = "athomeGuestConfiguratorBuilds";

const EMPTY_FILTERS: DynamicFilterValues = {
  price: [0, 0],
  brandSlugs: [],
  inStockOnly: true,
  attributes: {},
  ranges: {},
};

function peripheralProductCard(product: StorefrontProduct): ConfiguratorProductCard {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    thumbnailUrl: product.thumbnailUrl,
    effectivePrice: product.effectivePrice,
    compareAtPrice: product.compareAtPrice,
    promotionLabel: product.activePromotion?.promotionName,
    discountPercent: product.discountPercent,
    currencyCode: product.currencyCode,
    brandName: product.brand?.name,
    brandSlug: product.brand?.slug,
    stockStatus: product.stockStatus,
    stockQuantity: product.isAvailable ? 99 : 0,
    ratingAverage: product.ratingAverage,
    ratingCount: product.ratingCount,
    keySpecs: [],
  };
}

async function getPeripheralProducts(
  category: ConfiguratorCategoryKey,
  values: DynamicFilterValues,
): Promise<ConfiguratorProductsResponse> {
  const categoryLevel = category === "monitor" ? "categories" : "subcategories";
  const attr = Object.entries(values.attributes)
    .filter(([, selected]) => selected.length > 0)
    .map(([fieldKey, selected]) => `${fieldKey}:${selected.join("|")}`);
  const range = Object.entries(values.ranges)
    .filter(([, bounds]) => bounds.length === 2)
    .map(([fieldKey, bounds]) => `${fieldKey}:${bounds[0]}:${bounds[1]}`);
  const hasPriceRange = values.price[1] > values.price[0];
  const baseQuery = {
    categorySlug: categoryLevel === "categories" ? category : undefined,
    subCategorySlug: categoryLevel === "subcategories" ? category : undefined,
    brandSlugs: values.brandSlugs,
    inStockOnly: values.inStockOnly,
    minPrice: hasPriceRange ? values.price[0] : undefined,
    maxPrice: hasPriceRange ? values.price[1] : undefined,
    pageSize: 100,
  };

  const schemaPromise = getStorefrontCategoryFilters(category, categoryLevel, {
    attr,
    range,
    brandSlugs: values.brandSlugs,
    inStockOnly: values.inStockOnly,
    minPrice: baseQuery.minPrice,
    maxPrice: baseQuery.maxPrice,
  });
  const groups = await Promise.all([
    ...Object.entries(values.attributes)
      .filter(([, selected]) => selected.length > 0)
      .map(([fieldKey, selected]) =>
        getAllStorefrontProducts({
          ...baseQuery,
          attr: [`${fieldKey}:${selected.join("|")}`],
        })
      ),
    ...Object.entries(values.ranges)
      .filter(([, bounds]) => bounds.length === 2)
      .map(([fieldKey, bounds]) =>
        getAllStorefrontProducts({
          ...baseQuery,
          range: [`${fieldKey}:${bounds[0]}:${bounds[1]}`],
        })
      ),
  ]);
  const products = groups.length === 0
    ? await getAllStorefrontProducts(baseQuery)
    : groups[0].filter((product) =>
        groups.slice(1).every((group) =>
          group.some((candidate) => candidate.id === product.id)
        )
      );
  const schema = await schemaPromise;
  const items = products.map(peripheralProductCard);

  return {
    items,
    totalCount: items.length,
    page: 1,
    pageSize: items.length,
    totalPages: 1,
    brands: schema.brands.map((brand) => ({
      id: brand.brandId,
      name: brand.name,
      slug: brand.slug,
      productCount: brand.productCount,
    })),
    filters: schema.filters,
    hiddenByCompatibility: 0,
    hiddenByStock: 0,
    unknownCount: 0,
  };
}

const BACKEND_SLOT_META: Record<string, Pick<ConfiguratorCategory, "key" | "title" | "icon">> = {
  cpu: { key: "processor", title: "პროცესორი", icon: "/images/processor.webp" },
  motherboard: { key: "motherboard", title: "დედა დაფა", icon: "/images/motherboard.webp" },
  ram: { key: "ram", title: "ოპერატიული მეხსიერება", icon: "/images/ram.webp" },
  gpu: { key: "gpu", title: "ვიდეობარათი", icon: "/images/gpu.webp" },
  psu: { key: "psu", title: "კვების ბლოკი", icon: "/images/psu.webp" },
  case: { key: "case", title: "ქეისი", icon: "/images/case.webp" },
  cpucooler: { key: "cooler", title: "პროცესორის ქულერი (ჰაერის)", icon: "/images/cooler.webp" },
  liquidcooler: { key: "liquidCooler", title: "თხევადი გაგრილება", icon: "/images/cooler.webp" },
  storagessd: { key: "storage", title: "SSD მეხსიერება", icon: "/images/ssd.webp" },
  storagehdd: { key: "drive", title: "მყარი დისკი", icon: "/images/Harddrive.webp" },
  storagedrive: { key: "storageDrive", title: "საცავი", icon: "/images/Harddrive.webp" },
  casefan: { key: "caseFan", title: "ქეისის ქულერი", icon: "/images/fan.webp" },
  // Optional set accessories (F3). `backend:` keys keep them on the configurator
  // API instead of the legacy gaming-zone peripherals fallback.
  monitor: { key: "backend:monitor", title: "მონიტორი", icon: "/images/monitor.svg" },
  keyboard: { key: "backend:keyboard", title: "კლავიატურა", icon: "/images/keyboard.svg" },
  mouse: { key: "backend:mouse", title: "მაუსი", icon: "/images/mouse.svg" },
  headset: { key: "backend:headset", title: "ყურსასმენი", icon: "/images/headphones.svg" },
  speaker: { key: "backend:speaker", title: "დინამიკი", icon: "/images/speaker.svg" },
  mousepad: { key: "backend:mousepad", title: "მაუსპადი", icon: "/images/mouse.svg" },
};

const EN_CATEGORY_TITLES: Partial<Record<ConfiguratorCategoryKey, string>> = {
  processor: "Processor", motherboard: "Motherboard", ram: "Memory", gpu: "Graphics card",
  psu: "Power supply", cooler: "Air CPU cooler", liquidCooler: "Liquid cooling", case: "Case", drive: "Hard drive",
  storage: "SSD storage", storageDrive: "Storage", caseFan: "Case fan", os: "System license", monitor: "Monitor",
  headphones: "Headset", keyboard: "Keyboard", mouse: "Mouse", microphone: "Microphone",
  speaker: "Speakers",
  "backend:monitor": "Monitor", "backend:keyboard": "Keyboard", "backend:mouse": "Mouse",
  "backend:headset": "Headset", "backend:speaker": "Speakers", "backend:mousepad": "Mouse pad",
};

// backend slot -> a representative frontend key (for reconstructing a loaded build)
const BACKEND_TO_FRONTEND_SLOT: Partial<Record<ConfiguratorSlot, ConfiguratorCategoryKey>> =
  {
    cpu: "processor",
    motherboard: "motherboard",
    ram: "ram",
    gpu: "gpu",
    psu: "psu",
    case: "case",
    cpuCooler: "cooler",
    liquidCooler: "liquidCooler",
    storageDrive: "storageDrive",
    storageSsd: "storage",
    storageHdd: "drive",
    caseFan: "caseFan",
  };

function backendSlotForCategory(category: ConfiguratorCategoryKey): ConfiguratorSlot | undefined {
  if (category.startsWith("backend:")) return category.slice("backend:".length) as ConfiguratorSlot;
  return FRONTEND_TO_BACKEND_SLOT[category];
}

// Adapt a backend product card to the shape the existing modal/cards expect.
function adaptCard(
  card: ConfiguratorProductCard,
  category: ConfiguratorCategoryKey
): ConfiguratorProduct {
  const outOfStock = (card.stockStatus ?? "").toLowerCase().includes("out");
  const stock = card.stockQuantity == null
    ? (outOfStock ? 0 : 99)
    : Math.max(0, card.stockQuantity);
  return {
    id: card.id,
    category,
    title: card.name ?? "",
    slug: card.slug ?? undefined,
    image: normalizeMediaUrl(card.thumbnailUrl ?? undefined),
    price: card.effectivePrice,
    compareAtPrice: card.compareAtPrice ?? undefined,
    discountPercent: card.discountPercent,
    promotionLabel: card.promotionLabel ?? undefined,
    stock,
    stockStatus: card.stockStatus ?? undefined,
    hasOwnStock: card.hasOwnStock ?? undefined,
    brandName: card.brandName ?? undefined,
    brandSlug: card.brandSlug ?? undefined,
    compatibilityStatus: card.compatibilityStatus ?? undefined,
    specs: (card.keySpecs ?? []).map((spec) => ({
      label: spec.label ?? "",
      value: spec.value ?? "",
    })),
  };
}

export default function Configurator() {
  const en = useStorefrontLocale() === "en";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToCart, refreshCart } = useCommerce();

  const [selectedCategory, setSelectedCategory] =
    useState<ConfiguratorCategoryKey | null>(null);

  const [selectedProducts, setSelectedProducts] = useState<SelectedProducts>({});

  const [showPeripherals, setShowPeripherals] = useState(false);
  const [alert, setAlert] = useState<AlertState>(null);

  const [modalProducts, setModalProducts] = useState<ConfiguratorProduct[]>([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalRequestVersion, setModalRequestVersion] = useState(0);
  const [modalBrands, setModalBrands] = useState<ConfiguratorBrandFacet[]>([]);
  const [modalFilters, setModalFilters] = useState<StorefrontCategoryFilter[]>([]);
  const [filterValues, setFilterValues] = useState<DynamicFilterValues>(EMPTY_FILTERS);
  const [hiddenByCompatibility, setHiddenByCompatibility] = useState(0);
  const [hiddenByStock, setHiddenByStock] = useState(0);
  const [modalTotalCount, setModalTotalCount] = useState(0);
  const [selectionHints, setSelectionHints] = useState<string[]>([]);
  const [modalPorts, setModalPorts] = useState<ConfiguratorPortUsage[]>([]);
  const [modalAddMode, setModalAddMode] = useState<ConfiguratorAddMode | null>(null);
  const [hiddenBySameModel, setHiddenBySameModel] = useState(0);
  const [compatibilityFilterEnabled, setCompatibilityFilterEnabled] = useState(true);
  const [servedSlots, setServedSlots] = useState<ConfiguratorSlotDefinition[] | null>(null);

  const [checkResult, setCheckResult] = useState<ConfiguratorCheckResult | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [guestBuilds, setGuestBuilds] = useState<GuestBuild[]>([]);
  const [lastGuestBuildToken, setLastGuestBuildToken] = useState<string | null>(null);

  useEffect(() => {
    try {
      const now = Date.now();
      const stored = JSON.parse(localStorage.getItem(GUEST_BUILDS_KEY) || "[]") as GuestBuild[];
      const active = Array.isArray(stored)
        ? stored.filter((item) => item.token && new Date(item.expiresAt).getTime() > now)
        : [];
      setGuestBuilds(active);
      localStorage.setItem(GUEST_BUILDS_KEY, JSON.stringify(active));
    } catch {
      setGuestBuilds([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getConfiguratorSlots()
      .then((slots) => {
        if (active) setServedSlots([...slots].sort((a, b) => a.displayOrder - b.displayOrder));
      })
      .catch(() => {
        if (active) setServedSlots(null);
      });
    return () => { active = false; };
  }, []);

  const servedSystemCategories = useMemo(() => {
    if (!servedSlots) return systemUnitCategories;
    return servedSlots.map((definition) => {
      const meta = BACKEND_SLOT_META[String(definition.slot).toLowerCase()];
      const fallback: Pick<ConfiguratorCategory, "key" | "title" | "icon"> = {
        key: `backend:${definition.slot}`,
        title: String(definition.slot),
        icon: "/images/case.webp",
      };
      return { ...(meta ?? fallback), isRecommended: definition.isRecommended, productCount: definition.productCount, acceptsMultiple: definition.acceptsMultiple };
    });
  }, [servedSlots]);

  // F3: the switch's second view shows the backend's set accessories; older
  // backends without them keep the legacy local peripherals list.
  const pcCategories = useMemo(
    () => servedSystemCategories.filter((category) => !isAccessorySlot(backendSlotForCategory(category.key))),
    [servedSystemCategories],
  );
  const accessoryCategories = useMemo(
    () => servedSystemCategories.filter((category) => isAccessorySlot(backendSlotForCategory(category.key))),
    [servedSystemCategories],
  );
  const hasAccessorySlots = accessoryCategories.length > 0;
  const visibleCategories = showPeripherals
    ? (hasAccessorySlots ? accessoryCategories : peripheralCategories)
    : pcCategories;
  const selectedCategoryDefinition = selectedCategory
    ? servedSystemCategories.find((category) => category.key === selectedCategory)
    : undefined;

  // Load products for the opened slot — real data for backend-mapped slots,
  // local fallback for slots the backend doesn't support yet (os, peripherals).
  useEffect(() => {
    if (!selectedCategory) return;

    const backendSlot = backendSlotForCategory(selectedCategory);
    const isPeripheral = PERIPHERAL_SLUGS.has(selectedCategory);

    // slots the backend doesn't expose at all (e.g. os) → local fallback
    if (!backendSlot && !isPeripheral) {
      setModalProducts(
        configuratorProducts.filter((p) => p.category === selectedCategory)
      );
      setModalLoading(false);
      return;
    }

    let active = true;
    setModalLoading(true);
    setModalError(null);
    setModalProducts([]);
    setModalAddMode(null);
    setHiddenBySameModel(0);

    // Each unit is sent once: two identical sticks consume two slots (addMode=full).
    const selectedIds = compatibilityFilterEnabled
      ? (Object.keys(selectedProducts) as ConfiguratorCategoryKey[])
      // Single slots replace their current item; multi slots keep existing items in the check.
      .filter((key) => (key !== selectedCategory || selectedCategoryDefinition?.acceptsMultiple) && Boolean(backendSlotForCategory(key)))
          .flatMap((key) => selectedProducts[key]?.flatMap((item) =>
            Array.from({ length: Math.max(1, item.quantity || 1) }, () => Number(item.id))) ?? [])
          .filter((id) => Number.isInteger(id) && id > 0)
      : [];
    const request = backendSlot
      ? getConfiguratorSlotProducts(backendSlot, {
          selectedIds,
          brandSlugs: filterValues.brandSlugs,
          attributes: filterValues.attributes,
          ranges: filterValues.ranges,
          inStockOnly: filterValues.inStockOnly,
          minPrice: filterValues.price[1] > filterValues.price[0] ? filterValues.price[0] : undefined,
          maxPrice: filterValues.price[1] > filterValues.price[0] ? filterValues.price[1] : undefined,
          pageSize: 1000,
        })
      : getPeripheralProducts(selectedCategory, filterValues);

    request
      .then((response) => {
        if (!active) return;
        const items = response.items;
        if ((response.ignoredSelectedIds ?? 0) > 0) {
          if (process.env.NODE_ENV !== "production") {
            console.warn("Configurator API ignored malformed selectedIds", response.ignoredSelectedIds);
          }
          throw new Error("Configurator API ignored malformed selectedIds");
        }
        setModalBrands(response.brands ?? []);
        setModalFilters(response.filters ?? []);
        setHiddenByCompatibility(response.hiddenByCompatibility ?? 0);
        setHiddenByStock(response.hiddenByStock ?? 0);
        setModalTotalCount(response.totalCount ?? items.length);
        setSelectionHints(response.selectionHints ?? []);
        setModalPorts(response.ports ?? []);
        setModalAddMode(response.addMode ?? null);
        setHiddenBySameModel(response.hiddenBySameModel ?? 0);
        setModalProducts(
          (items ?? []).map((card) => adaptCard(card, selectedCategory))
        );
      })
      .catch(() => {
        if (active) {
          setModalProducts([]);
          setModalError(en
            ? "Products could not be loaded. Please try again."
            : "პროდუქტების ჩატვირთვა ვერ მოხერხდა. გთხოვთ, სცადოთ თავიდან.");
        }
      })
      .finally(() => {
        if (active) setModalLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCategory, selectedCategoryDefinition?.acceptsMultiple, filterValues, selectedProducts, compatibilityFilterEnabled, modalRequestVersion, en]);

  useEffect(() => {
    setFilterValues(EMPTY_FILTERS);
    setCompatibilityFilterEnabled(true);
  }, [selectedCategory]);

  const activeCategoryTitle = useMemo(() => {
    if (!selectedCategory) return "";
    const allCategories = [...servedSystemCategories, ...peripheralCategories];
    return (
      allCategories.find((category) => category.key === selectedCategory)
        ?.title || ""
    );
  }, [selectedCategory, servedSystemCategories]);

  const allSelectedProducts = useMemo(() => {
    return Object.values(selectedProducts).flatMap(
      (categoryProducts) => categoryProducts || []
    );
  }, [selectedProducts]);

  const localTotalPrice = useMemo(() => {
    return allSelectedProducts.reduce(
      (sum, product) => sum + product.price * product.quantity,
      0
    );
  }, [allSelectedProducts]);

  // Every distinct product is one entry; quantity carries repeated identical items.
  const backendSlots = useMemo<ConfiguratorBuildSlot[]>(() => {
    const slots: ConfiguratorBuildSlot[] = [];
    (Object.keys(selectedProducts) as ConfiguratorCategoryKey[]).forEach(
      (key) => {
        const backendSlot = backendSlotForCategory(key);
        if (backendSlot) {
          (selectedProducts[key] ?? []).forEach((product) => {
            slots.push({ slot: backendSlot, productId: product.id, quantity: product.quantity || 1 });
          });
        }
      }
    );
    return slots;
  }, [selectedProducts]);

  // Run compatibility check whenever the build changes (need ≥2 components).
  useEffect(() => {
    if (backendSlots.length < 2) {
      setCheckResult(null);
      return;
    }

    let active = true;
    checkConfiguratorBuild(backendSlots)
      .then((res) => {
        if (active) setCheckResult(res);
      })
      .catch(() => {
        if (active) setCheckResult(null);
      });

    return () => {
      active = false;
    };
  }, [backendSlots]);

  // Load a shared build from ?build=<token>.
  useEffect(() => {
    const token = searchParams.get("build");
    if (!token) return;

    getConfiguratorBuild(token)
      .then((build) => {
        const restored: SelectedProducts = {};
        build.slots.forEach((slot) => {
          const key = BACKEND_TO_FRONTEND_SLOT[slot.slot] ?? `backend:${slot.slot}`;
          const quantity = slot.quantity ?? 1;
          restored[key] = [
            ...(restored[key] ?? []),
            {
              id: slot.productId,
              category: key,
              title: slot.productName ?? "",
              image: normalizeMediaUrl(slot.thumbnailUrl ?? undefined),
              price: slot.price,
              stock: slot.stockQuantity == null
                ? ((slot.stockStatus ?? "").toLowerCase().includes("out") ? 0 : 99)
                : Math.max(0, slot.stockQuantity),
              stockStatus: slot.stockStatus ?? undefined,
              specs: [],
              quantity,
            },
          ];
        });
        setSelectedProducts(restored);
      })
      .catch(() => {});
  }, [searchParams]);

  const totalPrice = checkResult?.summary?.totalPrice ?? localTotalPrice;
  const modalPriceBounds = useMemo<[number, number]>(() => {
    if (modalProducts.length === 0) return [0, 0];
    const prices = modalProducts.map((product) => product.price);
    return [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))];
  }, [modalProducts]);
  const recommendedCategories = pcCategories.filter((category) => category.isRecommended);
  const recommendedFilled = recommendedCategories.filter(
    (category) => (selectedProducts[category.key]?.length ?? 0) > 0,
  ).length;
  const hasAirCooler = (selectedProducts.cooler?.length ?? 0) > 0;
  const hasLiquidCooler = (selectedProducts.liquidCooler?.length ?? 0) > 0;
  const coolerConflictIssue = checkResult?.allIssues.find(
    (issue) => issue.ruleCode?.toUpperCase() === "CPU_COOLER_CONFLICT",
  );
  const hasBlockingIssues = Boolean(
    checkResult && (
      checkResult.verdict === "incompatible" ||
      checkResult.blockingCount > 0 ||
      checkResult.allIssues.some((issue) => issue.severity?.toLowerCase() === "blocking")
    ),
  );

  const getSafeQuantity = (product: ConfiguratorProduct, quantity: number) => {
    return product.stock > 0
      ? Math.min(Math.max(1, quantity), product.stock)
      : 1;
  };

  const handleSelectProduct = async (
    product: ConfiguratorProduct,
    quantity: number
  ): Promise<ProductSelectionResult> => {
    const safeQuantity = getSafeQuantity(product, quantity);

    const categoryProducts = selectedProducts[product.category] || [];
    const alreadySelected = categoryProducts.some(
      (item) => item.id === product.id
    );

    if (!alreadySelected && product.stock <= 0) {
      return {
        allowed: false,
        message: en ? "This product is out of stock." : "პროდუქტი მარაგში არ არის.",
      };
    }

    // უკვე არჩეულ პროდუქტზე დაჭერა წაშლაა და თავსებადობის შემოწმება არ სჭირდება.
    if (!alreadySelected) {
      const candidateSlot = backendSlotForCategory(product.category);

      if (candidateSlot) {
        const acceptsMultiple = servedSlots?.find(
          (item) => String(item.slot).toLowerCase() === String(candidateSlot).toLowerCase()
        )?.acceptsMultiple ?? false;
        const candidateSlots = acceptsMultiple
          ? backendSlots.filter((item) => !(item.slot === candidateSlot && item.productId === product.id))
          : backendSlots.filter((item) => item.slot !== candidateSlot);
        candidateSlots.push({ slot: candidateSlot, productId: product.id, quantity: safeQuantity });

        // ერთი კომპონენტი ჯერ ვერავისთან იქნება შეუთავსებელი.
        if (candidateSlots.length >= 2) {
          try {
            const result = await checkConfiguratorBuild(candidateSlots);
            const isBlocked =
              result.verdict === "incompatible" ||
              result.blockingCount > 0 ||
              !result.isCompatible;

            if (isBlocked) {
              const message = result.allIssues
                .map((issue) => translateCompatibilityIssue(issue, en))
                .slice(0, 3)
                .join(" ");

              return {
                allowed: false,
                message:
                  message ||
                  (en ? "This product is not compatible with the selected components." : "ეს პროდუქტი არჩეულ კომპონენტებთან თავსებადი არ არის."),
              };
            }
          } catch {
            return {
              allowed: false,
              message: en
                ? "Compatibility check failed. Please try again."
                : "თავსებადობის შემოწმება ვერ მოხერხდა. გთხოვთ, კიდევ სცადოთ.",
            };
          }
        }
      }
    }

    setSelectedProducts((prev) => {
      const prevCategory = prev[product.category] || [];
      const isSelected = prevCategory.some((item) => item.id === product.id);

      if (isSelected) {
        return {
          ...prev,
          [product.category]: prevCategory.filter(
            (item) => item.id !== product.id
          ),
        };
      }

      const candidateSlot = backendSlotForCategory(product.category);
      const acceptsMultiple = candidateSlot
        ? servedSlots?.find((item) => String(item.slot).toLowerCase() === String(candidateSlot).toLowerCase())?.acceptsMultiple ?? false
        : false;
      const nextProducts = acceptsMultiple
        ? [...prevCategory, { ...product, quantity: safeQuantity }]
        : [{ ...product, quantity: safeQuantity }];
      // Keep multi-product slots together; single-product slots replace their selection.
      // slot-ს ბოლო პოზიციაზე გადავიტანთ (key ხელახლა ემატება), რომ summary-ში
      // ბოლოს არჩეული კომპონენტი ყოველთვის ზემოთ გამოჩნდეს.
      const rest = { ...prev };
      delete rest[product.category];
      return {
        ...rest,
        [product.category]: nextProducts,
      };
    });

    // ახალი კომპონენტის დამატებისას მოდალი თავისით დაიხუროს (წაშლისას/toggle-off არა)
    if (!alreadySelected) {
      setSelectedCategory(null);
    }

    return { allowed: true };
  };

  const handleUpdateQuantity = (
    product: ConfiguratorProduct,
    quantity: number
  ) => {
    const safeQuantity = getSafeQuantity(product, quantity);

    setSelectedProducts((prev) => {
      const categoryProducts = prev[product.category];
      if (!categoryProducts) return prev;

      return {
        ...prev,
        [product.category]: categoryProducts.map((item) =>
          item.id === product.id ? { ...item, quantity: safeQuantity } : item
        ),
      };
    });
  };

  const handleRemoveProduct = (category: ConfiguratorCategoryKey) => {
    setSelectedProducts((prev) => {
      const copied = { ...prev };
      delete copied[category];
      return copied;
    });
  };

  const handleClearConfiguration = () => {
    setSelectedProducts({});
    setCheckResult(null);
  };

  const handleSaveConfiguration = useCallback(async () => {
    if (hasBlockingIssues) {
      setAlert({
        type: "warning",
        message: en
          ? "Resolve the blocking compatibility issue before saving."
          : "შენახვამდე მოაგვარეთ თავსებადობის დამბლოკავი პრობლემა.",
      });
      return;
    }

    setSaving(true);
    try {
      const buildName = `${en ? "Configuration" : "კონფიგურაცია"} ${new Date().toLocaleDateString(en ? "en-GB" : "ka-GE")}`;
      const result = await saveConfiguratorBuild(
        buildName,
        backendSlots
      );
      const shareUrl =
        result.shareUrl ||
        (result.shareToken
          ? `${window.location.origin}/configurator?build=${result.shareToken}`
          : "");
      if (result.savedToProfile === false && result.expiresAt && result.shareToken) {
        const guestBuild: GuestBuild = {
          token: result.shareToken,
          name: buildName,
          expiresAt: result.expiresAt,
        };
        setGuestBuilds((items) => {
          const next = [guestBuild, ...items.filter((item) => item.token !== guestBuild.token)];
          localStorage.setItem(GUEST_BUILDS_KEY, JSON.stringify(next));
          return next;
        });
        setLastGuestBuildToken(result.shareToken);
      } else {
        setLastGuestBuildToken(null);
      }
      setAlert({
        type: "success",
        message: result.savedToProfile === false && result.expiresAt
          ? en
            ? `Configuration saved for 24 hours. Sign in to keep it permanently.${shareUrl ? ` Share link: ${shareUrl}` : ""}`
            : `კონფიგურაცია 24 საათით შეინახა. მუდმივად შესანახად გაიარეთ ავტორიზაცია.${shareUrl ? ` გასაზიარებელი ბმული: ${shareUrl}` : ""}`
          : shareUrl
          ? en ? `Configuration saved. Share link: ${shareUrl}` : `კონფიგურაცია შენახულია. გასაზიარებელი ბმული: ${shareUrl}`
          : en ? "Configuration saved." : "კონფიგურაცია შენახულია.",
      });
    } catch (error) {
      setAlert({
        type: "warning",
        message: error instanceof Error && error.message
          ? error.message
          : en
            ? "Could not save the configuration. Please try again later."
            : "კონფიგურაციის შენახვა ვერ მოხერხდა. სცადეთ მოგვიანებით.",
      });
    } finally {
      setSaving(false);
    }
  }, [backendSlots, en, hasBlockingIssues]);

  const handleAddToCart = useCallback(async () => {
    if (allSelectedProducts.length === 0) {
      setAlert({ type: "warning", message: en ? "Select components first." : "ჯერ აირჩიეთ კომპონენტები." });
      return;
    }
    setAddingToCart(true);
    try {
      for (const product of allSelectedProducts) {
        cacheProductInfo({
          productId: product.id,
          productName: product.title,
          imageUrl: product.image,
          sellingPrice: product.price,
          isInStock: product.stock > 0,
        });
        await addToCart(product.id, product.quantity || 1);
      }
      await refreshCart();
      router.push("/basket");
    } catch {
      setAlert({
        type: "warning",
        message: en ? "Could not add the configuration to the cart." : "კალათაში დამატება ვერ მოხერხდა.",
      });
    } finally {
      setAddingToCart(false);
    }
  }, [addToCart, allSelectedProducts, en, refreshCart, router]);

  const handleAddGuestBuildToCart = useCallback(async (token: string) => {
    setAddingToCart(true);
    try {
      const build = await getConfiguratorBuild(token);
      const availableSlots = build.slots.filter((slot) => {
        if (slot.stockQuantity != null) return slot.stockQuantity >= (slot.quantity ?? 1);
        return !(slot.stockStatus ?? "").toLowerCase().includes("out");
      });

      for (const slot of availableSlots) {
        // CommerceContext automatically routes this to the authenticated
        // profile cart or the guest local cart, while keeping the normal
        // storefront basket/header state in sync.
        cacheProductInfo({
          productId: slot.productId,
          productName: slot.productName || (en ? "Configuration component" : "კონფიგურაციის კომპონენტი"),
          imageUrl: slot.thumbnailUrl || "",
          sellingPrice: slot.price,
          isInStock: true,
        });
        await addToCart(slot.productId, slot.quantity ?? 1);
      }

      const skippedCount = build.slots.length - availableSlots.length;
      if (availableSlots.length === 0) {
        setAlert({
          type: "warning",
          message: en ? "No available products were found in this configuration." : "ამ კონფიგურაციაში ხელმისაწვდომი პროდუქტი ვერ მოიძებნა.",
        });
        return;
      }
      if (skippedCount > 0) {
        setAlert({
          type: "warning",
          message: en
            ? `${availableSlots.length} products were added. ${skippedCount} unavailable products were skipped.`
            : `${availableSlots.length} პროდუქტი დაემატა. ${skippedCount} მიუწვდომელი პროდუქტი გამოტოვებულია.`,
        });
      }
      await refreshCart();
      router.push("/basket");
    } catch {
      setAlert({
        type: "warning",
        message: en ? "Could not add the saved configuration to the cart." : "შენახული კონფიგურაციის კალათაში დამატება ვერ მოხერხდა.",
      });
    } finally {
      setAddingToCart(false);
    }
  }, [addToCart, en, refreshCart, router]);

  const handleDeleteGuestBuild = useCallback((token: string) => {
    setGuestBuilds((items) => {
      const next = items.filter((item) => item.token !== token);
      localStorage.setItem(GUEST_BUILDS_KEY, JSON.stringify(next));
      return next;
    });
    if (lastGuestBuildToken === token) setLastGuestBuildToken(null);
  }, [lastGuestBuildToken]);

  const renderCategoryCard = (category: ConfiguratorCategory) => {
    const categoryProducts = selectedProducts[category.key] || [];
    const isAirCoolerBlocked = category.key === "cooler" && categoryProducts.length === 0 && hasLiquidCooler;
    const isLiquidCoolerBlocked = category.key === "liquidCooler" && categoryProducts.length === 0 && hasAirCooler;
    const isCoolerBlocked = isAirCoolerBlocked || isLiquidCoolerBlocked;
    const hasCategoryConflict = Boolean(
      coolerConflictIssue &&
      (category.key === "cooler" || category.key === "liquidCooler") &&
      categoryProducts.some((product) =>
        !coolerConflictIssue.involvedProductIds?.length ||
        coolerConflictIssue.involvedProductIds.includes(product.id),
      ),
    );

    return (
      <ConfiguratorCategoryCard
        key={category.key}
        category={category}
        selectedProducts={categoryProducts}
        disabled={isCoolerBlocked}
        restrictionMessage={isCoolerBlocked
          ? (en ? "Cooling is already selected" : "გაგრილება უკვე არჩეულია")
          : undefined}
        compatibilityIssue={hasCategoryConflict
          ? translateCompatibilityIssue(coolerConflictIssue!, en)
          : undefined}
        onClick={() => setSelectedCategory(category.key)}
        onRemove={() => handleRemoveProduct(category.key)}
      />
    );
  };

  const breadcrumbs = en
    ? [{ label: "Home", href: "/" }, { label: "Configurator" }]
    : [{ label: "მთავარი გვერდი", href: "/" }, { label: "კონფიგურატორი" }];

  return (
    <>
      <div className={styles.breadcrumbWrap}>
        <Breadcrumb items={breadcrumbs} />
      </div>

      <main className={styles.configurator}>
        <div className={`site-wrapper ${styles.configuratorWrapper}`}>
          <div className={styles.layout}>
            <section className={styles.builder}>
              <div className={styles.toolbar}>
                <div className={styles.switchRow}>
                  <span className={!showPeripherals ? styles.activeLabel : ""}>
                    {en ? "System unit" : "სისტემური ბლოკი"}
                  </span>

                  <button
                    type="button"
                    className={`${styles.switch} ${
                      showPeripherals ? styles.switchActive : ""
                    }`}
                    onClick={() => setShowPeripherals((prev) => !prev)}
                    aria-label={en ? "Switch configurator type" : "კონფიგურატორის ტიპის შეცვლა"}
                  >
                    <span className={styles.switchThumb} />
                  </button>

                  <span className={showPeripherals ? styles.activeLabel : ""}>
                    {en ? "Monitor and peripherals" : "მონიტორი და პერიფერია"}
                  </span>
                </div>

                <button
                  type="button"
                  className={styles.resetViewBtn}
                  onClick={handleClearConfiguration}
                >
                  {en ? "Clear configuration" : "კონფიგურაციის გასუფთავება"}
                </button>
              </div>

              {checkResult && (
                <div
                  className={styles.compatBanner}
                  data-verdict={checkResult.verdict}
                >
                  <strong>
                    {checkResult.verdict === "compatible" &&
                      (en ? "✓ Components are compatible" : "✓ კომპონენტები თავსებადია")}
                    {checkResult.verdict === "hasWarnings" &&
                      (en ? "⚠ Compatible, with warnings" : "⚠ თავსებადია, მაგრამ არის გაფრთხილებები")}
                    {checkResult.verdict === "incompatible" &&
                      (en ? "✕ Components are not compatible" : "✕ კომპონენტები არ არის თავსებადი")}
                    {checkResult.verdict === "partialBuild" &&
                      (en ? "Configuration is incomplete" : "კონფიგურაცია არასრულია")}
                  </strong>
                  {checkResult.allIssues.length > 0 && (
                    <ul>
                      {checkResult.allIssues.slice(0, 5).map((issue, i) => (
                        <li key={i} data-severity={issue.severity?.toLowerCase()}>
                          {issue.severity?.toLowerCase() === "warning" ? "⚠ " : "✕ "}
                          {translateCompatibilityIssue(issue, en)}
                        </li>
                      ))}
                    </ul>
                  )}
                  {(selectedProducts.case?.length ?? 0) > 0 && checkResult.blockingCount > 0 && (
                    <button type="button" onClick={() => setSelectedCategory("case")}>
                      {en ? "Change case" : "ქეისის შეცვლა"}
                    </button>
                  )}
                </div>
              )}

              {!showPeripherals && recommendedCategories.length > 0 && (
                <div className={styles.buildProgress}>
                  <span>{en ? "Recommended components" : "რეკომენდებული კომპონენტები"}</span>
                  <div><i style={{ width: `${(recommendedFilled / recommendedCategories.length) * 100}%` }} /></div>
                  <strong>{recommendedFilled}/{recommendedCategories.length}</strong>
                </div>
              )}

              {checkResult?.power?.hasMeasuredCore && (
                <div className={styles.powerWidget}>
                  <div>
                    <span>{en ? "Measured CPU + GPU" : "CPU + GPU გაზომილი მაჩვენებელი"}</span>
                    <strong>{checkResult.power.measuredCoreWatts} W</strong>
                  </div>
                  <div>
                    <span>{en ? "Estimated total draw" : "სავარაუდო სრული მოხმარება"}</span>
                    <strong>≈ {checkResult.power.estimatedTotalWatts} W</strong>
                  </div>
                  <div>
                    <span>{en ? "Recommended power supply" : "რეკომენდებული კვების ბლოკი"}</span>
                    <strong>{checkResult.power.recommendedPsuWatts} W</strong>
                  </div>
                  {checkResult.power.psuRatedWatts > 0 && (
                    <div className={styles.powerLoad}>
                      <span>{en ? "PSU load" : "კვების ბლოკის დატვირთვა"} — {checkResult.power.loadPercent.toFixed(1)}%</span>
                      <div><i style={{ width: `${Math.min(100, checkResult.power.loadPercent)}%` }} /></div>
                      <small>{checkResult.power.psuRatedWatts} W PSU</small>
                    </div>
                  )}
                  <p>{en ? "The total is an estimate based on typical supporting components; overclocking is not included." : "სრული მოხმარება მიახლოებითია, დამხმარე კომპონენტების ტიპურ ხარჯზე დაყრდნობით; ოვერქლოქინგი გათვალისწინებული არ არის."}</p>
                </div>
              )}

              <div className={styles.grid}>
                {visibleCategories.map(renderCategoryCard)}
              </div>
            </section>

            <ConfiguratorSummary
              showPeripherals={showPeripherals}
              selectedProducts={selectedProducts}
              totalPrice={totalPrice}
              onSaveConfiguration={handleSaveConfiguration}
              onAddToCart={handleAddToCart}
              saving={saving}
              saveDisabled={hasBlockingIssues}
              addingToCart={addingToCart}
              guestBuilds={guestBuilds}
              onOpenGuestBuild={(token) => router.push(`/configurator?build=${encodeURIComponent(token)}`)}
              onAddGuestBuildToCart={handleAddGuestBuildToCart}
              onDeleteGuestBuild={handleDeleteGuestBuild}
              onOpenPrebuiltConfigurations={() => router.push("/products/brand/athomepc")}
            />
          </div>
        </div>

        {selectedCategory && (
          <ConfiguratorProductModal
            categoryKey={selectedCategory}
            title={selectedCategory && en ? EN_CATEGORY_TITLES[selectedCategory] ?? activeCategoryTitle : activeCategoryTitle || (en ? "Details" : "დეტალები")}
            products={modalProducts}
            loading={modalLoading}
            error={modalError}
            selectedProducts={selectedProducts[selectedCategory] || []}
            onClose={() => setSelectedCategory(null)}
            onSelect={handleSelectProduct}
            onUpdateQuantity={handleUpdateQuantity}
            brands={modalBrands}
            filters={modalFilters}
            filterValues={filterValues}
            priceBounds={modalPriceBounds}
            onFilterValuesChange={setFilterValues}
            hiddenByCompatibility={hiddenByCompatibility}
            hiddenByStock={hiddenByStock}
            totalCount={modalTotalCount}
            selectionHints={selectionHints}
            acceptsMultiple={selectedCategoryDefinition?.acceptsMultiple ?? false}
            ports={modalPorts.length > 0 ? modalPorts : checkResult?.ports ?? []}
            addMode={modalAddMode}
            hiddenBySameModel={hiddenBySameModel}
            onClearCompatibilityFilter={() => setCompatibilityFilterEnabled(false)}
            onRetry={() => setModalRequestVersion((version) => version + 1)}
          />
        )}

        {alert && (
          <div className={styles.alertOverlay}>
            <div className={styles.alertModal}>
              <button
                type="button"
                className={styles.alertClose}
                onClick={() => setAlert(null)}
                aria-label={en ? "Close" : "დახურვა"}
              >
                ×
              </button>

              <img
                src={
                  alert.type === "warning"
                    ? "/images/warning.svg"
                    : "/images/save.svg"
                }
                alt={alert.type}
                className={styles.alertIcon}
              />

              <p>
                {alert.message}

                {alert.type === "success" && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className={styles.alertLink}
                      onClick={() =>
                        router.push(
                          lastGuestBuildToken
                            ? `/configurator?build=${encodeURIComponent(lastGuestBuildToken)}`
                            : "/profile?tab=configurations",
                        )
                      }
                    >
                      {lastGuestBuildToken
                        ? (en ? "Open configuration" : "კონფიგურაციის გახსნა")
                        : (en ? "View saved configurations" : "შენახულ სისტემებში ნახვა")}
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
