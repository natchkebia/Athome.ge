"use client";

import { PRODUCT_PAYMENT_OPTIONS, type PaymentHint } from "@/lib/commerce/paymentSelection";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import DOMPurify from "isomorphic-dompurify";
import styles from "./ProductDetail.module.scss";
import pp from "./ProductPage.module.scss";
import ProductGallery, { type ProductGalleryImage } from "./ProductGallery";
// დროებით გამორთულია დამკვეთის მოთხოვნით.
// დასაბრუნებლად გააქტიურდეს import და ქვემოთ არსებული ProductReviews ბლოკი.
// import ProductReviews from "./ProductReviews";
import StockCheck from "./StockCheck";
import ProductSection from "../shared/ProductSection";
import {
  getDealStorefrontProducts,
  getStorefrontProductsByCategory,
  StorefrontProductDetail,
} from "@/lib/api/storefront";
import {
  mapStorefrontProductToCard,
  normalizeMediaUrl,
  StorefrontProductCard,
} from "@/lib/storefront/products";
import { useCommerce } from "@/contexts/CommerceContext";
import { useCompare } from "@/contexts/CompareContext";
import { useToast } from "@/contexts/ToastContext";
import { cacheProductInfo } from "@/lib/commerce/guestStore";
import { flyToTarget } from "@/lib/ui/flyToCart";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import PrebuiltConfigurator from "./PrebuiltConfigurator";
import type { PrebuiltPart } from "@/lib/api/prebuilt";

interface Spec {
  label: string;
  value: string;
}

interface SpecGroup {
  name: string;
  fields: Spec[];
}

function isModelSpec(label: string) {
  const normalizedLabel = label.trim().replace(/:$/, "").toLocaleLowerCase();
  return normalizedLabel === "model" || normalizedLabel === "მოდელი";
}

// componentType (backend enum) → ქართული სათაური. ენუმი შეიძლება გაიზარდოს —
// უცნობ ტიპს ვტოვებთ (არ ვხატავთ), ვიდრე მცდარ სათაურს ვაჩვენებდეთ.
const COMPONENT_TYPE_HEADINGS: Record<string, string> = {
  Cpu: "პროცესორები",
  Motherboard: "დედა დაფები",
  Ram: "ოპერატიული მეხსიერება",
  Gpu: "ვიდეობარათები",
  Psu: "კვების ბლოკები",
  Case: "ქეისები",
  CpuAirCooler: "ჰაერის ქულერები",
  LiquidCooler: "თხევადი გაგრილება (AIO)",
};
const COMPONENT_TYPE_HEADINGS_EN: Record<string, string> = {
  Cpu: "Processors", Motherboard: "Motherboards", Ram: "Memory", Gpu: "Graphics cards",
  Psu: "Power supplies", Case: "Cases", CpuAirCooler: "Air coolers", LiquidCooler: "Liquid cooling (AIO)",
};

const PREBUILT_GALLERY_SLOT_ORDER = [
  "case", "cpu", "motherboard", "gpu", "ram", "storagessd", "storagehdd",
  "storagedrive", "psu", "cpuaircooler", "cpucooler", "liquidcooler", "casefan",
];

function sanitizeRichText(html: string) {
  let sanitized = DOMPurify.sanitize(html)
    // Rich-text editor-ის ცარიელი აბზაცები ვიზუალურ დიდ დაშორებებს ქმნის.
    .replace(/<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, "")
    .replace(/(?:<br\s*\/?>)?(?:\s|&nbsp;)+(?=<\/p>)/gi, "");

  // თუ რედაქტორში პროდუქტის წყაროს URL ცალკე აბზაცადაა ჩასმული,
  // URL-ის ნაცვლად აღწერის თავში პირველი გამუქებული სათაური გავხადოთ ბმული.
  const standaloneUrl = sanitized.match(
    /<p>\s*(https?:\/\/[^\s<]+)\s*<\/p>/i,
  );

  if (standaloneUrl && !/<(?:strong|b)>\s*<a\b/i.test(sanitized)) {
    let linkedHeading = false;
    sanitized = sanitized.replace(
      /<(strong|b)>([\s\S]*?)<\/\1>/i,
      (_match, tag, content) => {
        linkedHeading = true;
        return `<${tag}><a href="${standaloneUrl[1]}">${content}</a></${tag}>`;
      },
    );

    if (linkedHeading) {
      sanitized = sanitized.replace(standaloneUrl[0], "");
    }
  }

  // მხოლოდ ტექსტურ კვანძებში არსებული bare URL-ები გადავაქციოთ ბმულებად;
  // უკვე არსებულ HTML ატრიბუტებსა და <a>-ებს არ ვეხებით.
  let insideAnchor = false;
  const linkedHtml = sanitized
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<a\b/i.test(part)) insideAnchor = true;
        if (/^<\/a\b/i.test(part)) insideAnchor = false;
        return part;
      }

      if (insideAnchor) return part;

      return part.replace(
        /https?:\/\/[^\s<]+/gi,
        (url) =>
          `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`,
      );
    })
    .join("");

  // აღწერაში რედაქტორიდან უკვე მოსული ბმულებიც ახალ ჩანართში გავხსნათ.
  // ატრიბუტებს sanitize-ის შემდეგ ვამატებთ, რადგან DOMPurify `target`-ს შლის.
  return linkedHtml.replace(/<a\b([^>]*)>/gi, (_match, rawAttributes) => {
    const attributes = String(rawAttributes)
      .replace(/\s+target\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s+rel\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

    return `<a${attributes} target="_blank" rel="noopener noreferrer">`;
  });
}

function isBlankRichText(html?: string | null) {
  return (
    !html ||
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/\u00a0/g, " ")
      .trim() === ""
  );
}

type PaymentMethod = PaymentHint["method"];

const PAYMENT_METHOD_ORDER: PaymentMethod[] = ["card", "installment", "splitPayment"];
const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { ka: string; en: string }> = {
  card: { ka: "ბარათით", en: "By card" },
  installment: { ka: "განვადებით", en: "Installments" },
  splitPayment: { ka: "ნაწილ-ნაწილ", en: "Split pay" },
};

const KEY_SPEC_LIMIT = 8;
const KEY_SPEC_MAX_VALUE_LENGTH = 24;
const YES_VALUES = new Set(["კი", "დიახ", "აქვს", "yes", "true", "+"]);
const NO_VALUES = new Set(["არა", "არ აქვს", "no", "false", "-", "—"]);

function specFlag(value: string): "yes" | "no" | null {
  const normalized = value.trim().toLocaleLowerCase();
  if (YES_VALUES.has(normalized)) return "yes";
  if (NO_VALUES.has(normalized)) return "no";
  return null;
}

function splitPrice(value: number) {
  const [integer, decimals] = value.toFixed(2).split(".");
  return { integer: integer.replace(/\B(?=(\d{3})+$)/g, " "), decimals };
}

// Prebuilt names come as "CPU / GPU / RAM / storage": the first two parts are the
// headline, the rest the subtitle (as in the design). Other names stay whole.
function splitTitle(name: string, prebuilt: boolean) {
  const parts = name.split(" / ").map((part) => part.trim()).filter(Boolean);
  if (!prebuilt || parts.length < 3) return { lines: [name], subtitle: "" };
  return { lines: parts.slice(0, 2), subtitle: parts.slice(2).join(" / ") };
}

const Icon = ({ d, size = 18, children }: { d?: string; size?: number; children?: React.ReactNode }) => (
  <svg className={pp.icon} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);

export interface ProductDetailProps {
  product: StorefrontProductDetail;
  routeCategory?: string;
  routeSlug?: string;
}

type ProductInfoTab = "details" | "reviews";

export default function ProductDetail({
  product,
  routeCategory,
  routeSlug,
}: ProductDetailProps) {
  const en = useStorefrontLocale() === "en";
  const [activeInfoTab, setActiveInfoTab] =
    useState<ProductInfoTab>("details");
  const [showFullShortDescription, setShowFullShortDescription] = useState(false);
  const [configuredPrice, setConfiguredPrice] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [quantityInput, setQuantityInput] = useState("1");
  const [quotedParts, setQuotedParts] = useState<PrebuiltPart[] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [dealPricing, setDealPricing] = useState<{
    referencePrice: number;
    effectivePrice: number;
    discountPercent?: number | null;
  } | null>(null);
  const [isShortDescriptionOverflowing, setIsShortDescriptionOverflowing] =
    useState(false);
  const shortDescriptionRef = useRef<HTMLDivElement>(null);
  const mobilePurchaseBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = mobilePurchaseBarRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const updateHeight = () => {
      root.style.setProperty("--product-purchase-bar-height", `${bar.getBoundingClientRect().height}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--product-purchase-bar-height");
    };
  }, []);

  const { addToCart, toggleWishlist, wishlistProductIds } = useCommerce();
  const { toggleCompare, compareIds, maxItems } = useCompare();
  const { showToast } = useToast();
  const router = useRouter();
  const isCompared = compareIds.has(product.id);
  const isAvailable = product.isAvailable && product.stockStatus !== "OutOfStock";
  const maxQuantity = Math.max(1, Math.floor(product.totalEffectiveQuantity || 1));
  const isAthomePrebuilt = product.brand?.slug?.toLocaleLowerCase() === "athomepc";
  const [fallbackRelatedProducts, setFallbackRelatedProducts] = useState<
    StorefrontProductCard[]
  >([]);
  const productImages = product.images ?? [];
  const baseImages: ProductGalleryImage[] =
    productImages.length > 0
      ? [...productImages]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((image) => ({
            url: normalizeMediaUrl(image.url),
            altText: image.altText || product.name,
          }))
      : [{ url: "/images/discountPc.png", altText: product.name }];
  const quotedImages: ProductGalleryImage[] = [...(quotedParts ?? [])]
    .filter((part) => Boolean(part.thumbnailUrl))
    .sort((a, b) => {
      const aIndex = PREBUILT_GALLERY_SLOT_ORDER.indexOf(a.slot.toLocaleLowerCase());
      const bIndex = PREBUILT_GALLERY_SLOT_ORDER.indexOf(b.slot.toLocaleLowerCase());
      return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) -
        (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
    })
    .map((part) => ({
      url: normalizeMediaUrl(part.thumbnailUrl ?? undefined),
      altText: part.productName,
    }));
  const galleryImages = quotedImages.length > 0 ? quotedImages : baseImages;
  // Backend აბრუნებს ჯგუფებსა და ველებს ჩვენების რიგით — არ ვახარისხებთ.
  const specGroups: SpecGroup[] = (product.specifications ?? [])
    .map((group) => ({
          name: group.name,
          fields: (group.fields ?? []).map((field) => ({
            label: field.label,
            value: field.value || "-",
          })),
        }))
    .filter((group) => Boolean(group.name) && group.fields.length > 0);
  const specifications = specGroups.flatMap((group) => group.fields);
  const keySpecs = specifications
    .filter((spec) => !isModelSpec(spec.label) && spec.value !== "-" && spec.value.length <= KEY_SPEC_MAX_VALUE_LENGTH)
    .slice(0, KEY_SPEC_LIMIT);
  // Two balanced columns of spec groups, filled in backend order.
  const specColumns = specGroups.reduce<{ groups: SpecGroup[]; rows: number }[]>(
    (columns, group) => {
      const target = columns[0].rows <= columns[1].rows ? columns[0] : columns[1];
      target.groups.push(group);
      target.rows += group.fields.length + 2;
      return columns;
    },
    [{ groups: [], rows: 0 }, { groups: [], rows: 0 }],
  ).filter((column) => column.groups.length > 0);

  const technicalOverviewHtml = isBlankRichText(product.technicalOverview)
    ? ""
    : sanitizeRichText(product.technicalOverview as string);
  const boxContents = product.boxContents ?? [];
  const alternativeProducts = (product.alternativeProducts ?? []).map(
    mapStorefrontProductToCard
  );
  const accessoryProducts = (product.accessoryProducts ?? []).map(
    mapStorefrontProductToCard
  );
  const upsellProducts = (product.upsellProducts ?? []).map(
    mapStorefrontProductToCard
  );
  // ჯგუფებს ვხატავთ ჩამოსვლის რიგით; უცნობ componentType-ს ვტოვებთ.
  const compatibleGroups = (product.compatibleProducts ?? [])
    .map((group) => ({
      heading: (en ? COMPONENT_TYPE_HEADINGS_EN : COMPONENT_TYPE_HEADINGS)[group.componentType] ?? "",
      products: (group.products ?? []).map(mapStorefrontProductToCard),
    }))
    .filter((group) => group.heading !== "" && group.products.length > 0);
  const backendRelatedProducts = product.relatedProducts ?? [];
  const relatedProducts =
    backendRelatedProducts.length > 0
      ? backendRelatedProducts.map(mapStorefrontProductToCard)
      : fallbackRelatedProducts;
  const detailReferencePrice = product.pricing.compareAtPrice ?? 0;
  const currentPrice =
    dealPricing?.effectivePrice ?? product.pricing.effectivePrice;
  const referencePrice = Math.max(
    detailReferencePrice,
    dealPricing?.referencePrice ?? 0
  );
  const oldPrice =
    referencePrice > currentPrice
      ? referencePrice
      : undefined;
  const authoritativeDiscount = dealPricing ? dealPricing.discountPercent : product.discountPercent;
  const discountPercent = authoritativeDiscount !== undefined
    ? (typeof authoritativeDiscount === "number" && Number.isFinite(authoritativeDiscount) && authoritativeDiscount > 0 ? authoritativeDiscount : 0)
    : oldPrice ? Math.ceil(((oldPrice - currentPrice) / oldPrice) * 100) : 0;

  useEffect(() => {
    let isMounted = true;

    if (
      (product.discountPercent ?? 0) > 0 ||
      detailReferencePrice > product.pricing.effectivePrice
    ) {
      setDealPricing(null);
      return;
    }

    const dealCategorySlug =
      product.subCategory?.slug || product.category?.slug || routeCategory;

    getDealStorefrontProducts({
      categorySlugs: dealCategorySlug ? [dealCategorySlug] : undefined,
      page: 1,
      pageSize: 100,
    })
      .then((response) => {
        if (!isMounted) return;

        const deal = response.items.find(
          (item) => item.id === product.id || item.slug === product.slug
        );
        setDealPricing(
          deal
            ? {
                referencePrice: deal.compareAtPrice ?? 0,
                effectivePrice: deal.effectivePrice,
                discountPercent: deal.discountPercent,
              }
            : null
        );
      })
      .catch(() => {
        if (isMounted) setDealPricing(null);
      });

    return () => {
      isMounted = false;
    };
  }, [
    detailReferencePrice,
    product.discountPercent,
    product.category?.slug,
    product.id,
    product.pricing.effectivePrice,
    product.slug,
    product.subCategory?.slug,
    routeCategory,
  ]);

  useEffect(() => {
    let isMounted = true;

    if (backendRelatedProducts.length > 0) {
      setFallbackRelatedProducts([]);
      return;
    }

    getStorefrontProductsByCategory(product.category.slug, 8)
      .then((items) => {
        if (!isMounted) return;

        setFallbackRelatedProducts(
          items
            .filter((item) => item.slug !== product.slug)
            .map(mapStorefrontProductToCard)
        );
      })
      .catch(() => {
        if (isMounted) setFallbackRelatedProducts([]);
      });

    return () => {
      isMounted = false;
    };
  }, [product.category.slug, backendRelatedProducts.length, product.slug]);

  useEffect(() => {
    setShowFullShortDescription(false);
    setIsShortDescriptionOverflowing(false);
    setActiveInfoTab("details");
    setQuotedParts(null);
    setQuantity(1);
    setQuantityInput("1");
  }, [product.id]);

  const updateQuantity = (value: number) => {
    if (!Number.isFinite(value)) return;
    const nextQuantity = Math.min(maxQuantity, Math.max(1, Math.trunc(value)));
    setQuantity(nextQuantity);
    setQuantityInput(String(nextQuantity));
  };

  const handleQuantityInput = (value: string) => {
    if (!/^\d*$/.test(value)) return;

    setQuantityInput(value);
    if (value === "") return;

    const nextQuantity = Number(value);
    if (nextQuantity > maxQuantity) {
      setQuantity(maxQuantity);
      setQuantityInput(String(maxQuantity));
      showToast(
        en
          ? `Only ${maxQuantity} item${maxQuantity === 1 ? "" : "s"} are available`
          : `მარაგში მაქსიმუმ ${maxQuantity} ერთეულია`,
        "error",
      );
      return;
    }

    if (nextQuantity >= 1) setQuantity(nextQuantity);
  };

  const commitQuantityInput = () => {
    if (quantityInput === "" || Number(quantityInput) < 1) {
      setQuantity(1);
      setQuantityInput("1");
    }
  };

  useEffect(() => {
    const description = shortDescriptionRef.current;
    if (!description || showFullShortDescription) return;

    const measureOverflow = () => {
      setIsShortDescriptionOverflowing(
        description.scrollHeight > description.clientHeight + 1,
      );
    };

    measureOverflow();
    const observer = new ResizeObserver(measureOverflow);
    observer.observe(description);

    return () => observer.disconnect();
  }, [product.shortDescription, showFullShortDescription]);

  // სტუმრის კალათისთვის — ჩვენების ინფოს ქეშირება.
  const cacheInfo = () =>
    cacheProductInfo({
      productId: product.id,
      productName: product.name,
      imageUrl: galleryImages[0].url,
      slug: product.slug,
      sellingPrice: currentPrice,
      oldPrice,
      isInStock: isAvailable && product.totalEffectiveQuantity > 0,
      availableQuantity: Math.max(0, product.totalEffectiveQuantity),
    });

  // "ყიდვა" — ამატებს კალათაში და გადაჰყავს კალათის გვერდზე (სტუმარსაც).
  const handleBuyNow = async () => {
    if (!isAvailable) return;
    cacheInfo();
    await addToCart(product.id, quantity);
    router.push("/basket");
  };

  const handlePaymentChoice = async (selection: PaymentHint) => {
    if (!isAvailable || configuredPrice != null) return;
    cacheInfo();
    try {
      await addToCart(product.id, quantity);
      router.push(`/delivery?method=${selection.method}&bank=${selection.bank}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : (en ? "Could not add product" : "პროდუქტი ვერ დაემატა"), "error");
    }
  };

  // "დამატება" — ამატებს კალათაში, სურათი კალათისკენ ფრინავს, აჩვენებს დადასტურებას.
  const handleAddToCart = async (event: React.MouseEvent) => {
    if (!isAvailable) return;
    const sourceEl = event.currentTarget as HTMLElement;
    cacheInfo();
    flyToTarget(sourceEl, galleryImages[0].url, "cart");
    await addToCart(product.id, quantity);
  };

  // "მახასიათებლები ↓" / "კომპლექტაცია ↓" — smooth scroll below the fixed header.
  const handleJumpDown = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (!isAthomePrebuilt) setActiveInfoTab("details");
    window.requestAnimationFrame(() => {
      const target = isAthomePrebuilt
        ? document.getElementById("build")
        : document.getElementById("product-specs") ??
          document.getElementById("product-full-specs") ??
          document.getElementById("product-details");
      if (!target) return;
      const header = document.querySelector<HTMLElement>(".fixed-header");
      const headerHeight = header && getComputedStyle(header).position === "fixed" ? header.offsetHeight : 0;
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - headerHeight - 16,
        behavior: "smooth",
      });
    });
  };

  // "შედარება" — შედარების სიაში ამატებს/ხსნის.
  const handleCompare = () => {
    const result = toggleCompare({
      id: product.id,
      // URL-ის პარამეტრები ყოველთვის სწორია — backend-ის slug ხან აკლია.
      slug: product.slug || routeSlug || "",
      category: product.category?.slug || routeCategory || "",
      title: product.name,
      image: galleryImages[0].url,
      newPrice: currentPrice,
      oldPrice,
    });

    if (result !== "added" && result !== "removed") {
      showToast(en ? `You can compare up to ${maxItems} products` : `შედარებაში მაქსიმუმ ${maxItems} პროდუქტია`, "error");
    }
  };

  const title = splitTitle(product.name, isAthomePrebuilt);
  const displayPrice = configuredPrice ?? currentPrice;
  const priceParts = splitPrice(displayPrice);
  const isWishlisted = wishlistProductIds.has(product.id);
  const purchaseLocked = !isAvailable || configuredPrice != null;
  const paymentMethods = PAYMENT_METHOD_ORDER.filter((method) =>
    PRODUCT_PAYMENT_OPTIONS.some((option) => option.method === method),
  );
  const paymentCards = PRODUCT_PAYMENT_OPTIONS.filter((option) => option.method === paymentMethod);
  const typeCategory = product.subCategory ?? product.category;
  const hasOverview = Boolean(product.descriptionHtml) || Boolean(technicalOverviewHtml) || keySpecs.length > 0 || boxContents.length > 0;
  const detailsEmpty = !hasOverview && specGroups.length === 0;

  return (
    <div className={styles.mainContainer} data-product-detail="true">
      <section className={pp.hero}>
        <div className={pp.galleryColumn}>
          <ProductGallery
            images={galleryImages}
            discountPercent={discountPercent}
            badge={isAthomePrebuilt ? (en ? "Prebuilt PC" : "აწყობილი კომპიუტერი") : undefined}
            wishlist={{ active: isWishlisted, onToggle: () => void toggleWishlist(product.id) }}
          />
        </div>

        <div className={pp.info}>
          {product.activePromotion?.promotionName && (
            <span className={pp.promotionBadge}>{product.activePromotion.promotionName}</span>
          )}
          <p className={pp.eyebrow}>
            <Link className={pp.eyebrowBrand} href={`/products/brand/${encodeURIComponent(product.brand.slug)}`}>
              {product.brand.name}
            </Link>
            <span aria-hidden="true">·</span>
            <Link href={`/products/${encodeURIComponent(typeCategory.slug)}`}>{typeCategory.name}</Link>
          </p>
          <h1 className={pp.title}>
            {title.lines.map((line, index) => <span key={index}>{line}</span>)}
            {title.subtitle && <span className={pp.titleSub}>{title.subtitle}</span>}
          </h1>

          {product.shortDescription && (
            <div className={pp.lead}>
              <div
                ref={shortDescriptionRef}
                className={`${pp.leadText} ${!showFullShortDescription ? pp.leadCollapsed : ""}`}
                dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.shortDescription) }}
              />
              {isShortDescriptionOverflowing && (
                <button
                  type="button"
                  className={pp.leadToggle}
                  aria-expanded={showFullShortDescription}
                  onClick={() => setShowFullShortDescription((current) => !current)}
                >
                  {showFullShortDescription ? (en ? "Show less" : "ნაკლების ნახვა") : (en ? "Show more" : "მეტის ნახვა")}
                </button>
              )}
            </div>
          )}

          <div className={pp.chips}>
            <span className={pp.chip}><em>{en ? "Code" : "კოდი"}</em>{product.id}</span>
            {product.sku && <span className={pp.chip} title={en ? "Manufacturer code" : "მწარმოებლის კოდი"}>{product.sku}</span>}
            {product.model && (product.officialUrl ? (
              <a className={pp.chip} href={product.officialUrl} target="_blank" rel="noopener noreferrer nofollow" title={en ? "Model — official page" : "მოდელი — ოფიციალური გვერდი"}>
                {product.model} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className={pp.chip} title={en ? "Model" : "მოდელი"}>{product.model}</span>
            ))}
            <a className={pp.jumpLink} href={isAthomePrebuilt ? "#build" : "#product-specs"} onClick={handleJumpDown}>
              {isAthomePrebuilt ? (en ? "Configuration" : "კომპლექტაცია") : (en ? "Specifications" : "მახასიათებლები")}
              <Icon size={16} d="M12 5v14M6 13l6 6 6-6" />
            </a>
          </div>

          {!isAthomePrebuilt && (
            <div className={pp.stockRow}>
              <span className={`${pp.stockDot} ${!isAvailable ? pp.stockDotOut : ""}`} aria-hidden="true" />
              <span>{isAvailable ? (en ? "In stock" : "მარაგშია") : (en ? "Out of stock" : "ამოწურულია")}</span>
              <span aria-hidden="true">·</span>
              <span>{en ? "Stock by location:" : "მარაგი ლოკაციების მიხედვით:"}</span>
              <StockCheck stockLocations={product.stockLocations ?? []} />
            </div>
          )}

          <div className={pp.buyCard}>
            <div className={pp.priceRow}>
              <div>
                <p className={pp.priceLabel}>{en ? "Price" : "ფასი"}</p>
                <p className={pp.price}>
                  {priceParts.integer}<span>.{priceParts.decimals} ₾</span>
                </p>
                {oldPrice && configuredPrice == null && (
                  <p className={pp.oldPriceRow}>
                    <s>{splitPrice(oldPrice).integer}.{splitPrice(oldPrice).decimals} ₾</s>
                    {discountPercent > 0 && <span className={pp.discountTag}>-{Math.abs(discountPercent)}%</span>}
                  </p>
                )}
              </div>
              <div className={pp.qty} role="group" aria-label={en ? "Quantity" : "რაოდენობა"}>
                <button type="button" onClick={() => updateQuantity(quantity - 1)} disabled={quantity <= 1 || !isAvailable} aria-label={en ? "Decrease quantity" : "რაოდენობის შემცირება"}>
                  <Icon d="M5 12h14" />
                </button>
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={quantityInput} onFocus={(event) => event.currentTarget.select()} onChange={(event) => handleQuantityInput(event.target.value)} onBlur={commitQuantityInput} onWheel={(event) => event.currentTarget.blur()} aria-label={en ? "Product quantity" : "პროდუქტის რაოდენობა"} />
                <button type="button" onClick={() => updateQuantity(quantity + 1)} disabled={quantity >= maxQuantity || !isAvailable} aria-label={en ? "Increase quantity" : "რაოდენობის გაზრდა"}>
                  <Icon d="M12 5v14M5 12h14" />
                </button>
              </div>
            </div>
            {quantity > 1 && (
              <p className={pp.total} aria-live="polite">
                {en ? "Total:" : "სულ:"} <span>{splitPrice(displayPrice * quantity).integer}.{splitPrice(displayPrice * quantity).decimals} ₾</span>
              </p>
            )}

            <button type="button" className={pp.buyButton} onClick={handleBuyNow} disabled={purchaseLocked}>
              {configuredPrice != null ? (en ? "Use the configured cart button below" : "გამოიყენეთ კონფიგურაციის ღილაკი ქვემოთ") : isAvailable ? (en ? "Buy now" : "ყიდვა") : (en ? "Out of stock" : "ამოწურულია")}
              {!purchaseLocked && <Icon size={20} d="M5 12h14M13 6l6 6-6 6" />}
            </button>
            <div className={pp.secondaryRow}>
              <button type="button" className={pp.outlineButton} onClick={handleAddToCart} disabled={purchaseLocked}>
                <Icon><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></Icon>
                {configuredPrice != null ? (en ? "Configured below" : "კონფიგურაცია ქვემოთაა") : isAvailable ? (en ? "Add to cart" : "კალათაში დამატება") : (en ? "Out of stock" : "ამოწურულია")}
              </button>
              <button type="button" className={`${pp.outlineButton} ${pp.compareButton} ${isCompared ? pp.compareActive : ""}`} onClick={handleCompare} aria-pressed={isCompared}>
                <Icon d="M8 3L4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
                {isCompared ? (en ? "In comparison" : "შედარებაშია") : (en ? "Compare" : "შედარება")}
              </button>
            </div>

            <div aria-hidden="true" className={pp.cardDivider} />
            <div className={pp.payment}>
              <p className={pp.paymentLabel} id="product-payment-label">{en ? "Payment method" : "გადახდის მეთოდი"}</p>
              <div className={pp.payTabs} role="group" aria-labelledby="product-payment-label">
                {paymentMethods.map((method) => (
                  <button key={method} type="button" aria-pressed={paymentMethod === method} onClick={() => setPaymentMethod(method)}>
                    {PAYMENT_METHOD_LABELS[method][en ? "en" : "ka"]}
                  </button>
                ))}
              </div>
              <div className={pp.paymentOptions}>
                {paymentCards.map((option) => (
                  <button
                    key={`${option.method}-${option.bank}`}
                    type="button"
                    className={pp.paymentOption}
                    aria-label={en ? option.labelEn : option.labelKa}
                    disabled={purchaseLocked || (option.method === "splitPayment" && currentPrice * quantity < 50)}
                    onClick={() => handlePaymentChoice(option)}
                  >
                    <span>{en ? option.labelEn : option.labelKa}</span>
                    {option.extraIcons?.length ? (
                      <span className={pp.paymentLogos}>
                        <img src={option.icon} alt="" />
                        {option.extraIcons.map((icon) => <img key={icon} src={icon} alt="" />)}
                      </span>
                    ) : (
                      <img src={option.icon} alt="" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={pp.serviceLinks}>
            <Link href="/delivery-info">
              <Icon size={20}><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></Icon>
              <span>{en ? "Delivery" : "მიწოდება"}</span>
              <Icon size={16} d="M9 18l6-6-6-6" />
            </Link>
            <Link href="/services">
              <Icon size={20} d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              <span>{en ? "Service" : "სერვისი"}</span>
              <Icon size={16} d="M9 18l6-6-6-6" />
            </Link>
          </div>
        </div>
      </section>

      {isAthomePrebuilt && (
        <PrebuiltConfigurator
          productId={product.id}
          onConfiguredPrice={setConfiguredPrice}
          onQuotedPartsChange={setQuotedParts}
        />
      )}

      <section className={pp.details} id="product-details">
        <div className={pp.tabs} role="tablist" aria-label={en ? "Product information" : "პროდუქტის ინფორმაცია"}>
          {([
            ["details", en ? "Product details" : "პროდუქტის დეტალები"],
            ["reviews", en ? "Reviews" : "მიმოხილვა"],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeInfoTab === tab}
              aria-controls={`product-info-panel-${tab}`}
              id={`product-info-tab-${tab}`}
              onClick={() => setActiveInfoTab(tab)}
            >
              {label}
              {tab === "reviews" && <span className={pp.tabCount}>{product.ratingCount ?? 0}</span>}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`product-info-panel-${activeInfoTab}`} aria-labelledby={`product-info-tab-${activeInfoTab}`}>
          {activeInfoTab === "details" && detailsEmpty && (
            <p className={pp.emptyTab}>{en ? "Product details are not available." : "პროდუქტის დეტალები არ არის დამატებული."}</p>
          )}

          {activeInfoTab === "details" && (keySpecs.length > 0 || boxContents.length > 0) && (
            <div className={pp.overview}>
              <div className={pp.overviewMain}>
                {keySpecs.length > 0 && (
                  <div id="product-specs" className={pp.jumpTarget}>
                    <h2 className={pp.subHeading}>{en ? "Key specifications" : "მთავარი მახასიათებლები"}</h2>
                    <dl className={pp.keySpecs}>
                      {keySpecs.map((spec, index) => (
                        <div key={`${spec.label}-${index}`}>
                          <dt>{spec.label}</dt>
                          <dd>{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
              {boxContents.length > 0 && (
                <aside className={pp.boxCard}>
                  <h2>
                    <Icon size={22}><path d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" /></Icon>
                    {en ? "What's in the box" : "შეფუთვის შემადგენლობა"}
                  </h2>
                  <ul>
                    {boxContents.map((item, index) => (
                      <li key={`bc-${index}`}><Icon d="M20 6L9 17l-5-5" /><span>{item}</span></li>
                    ))}
                  </ul>
                </aside>
              )}
            </div>
          )}

          {activeInfoTab === "details" && specGroups.length > 0 && (
            <div className={`${pp.fullSpecs} ${pp.jumpTarget}`} id="product-full-specs">
              <h2>{en ? "Full specifications" : "სრული მახასიათებლები"}</h2>
              <div className={pp.specColumns}>
                {specColumns.map((column, columnIndex) => (
                  <div key={columnIndex}>
                    {column.groups.map((group, groupIndex) => (
                      <div className={pp.specGroup} key={`${group.name}-${groupIndex}`}>
                        <h3>{group.name}</h3>
                        <dl>
                          {group.fields.map((spec, index) => {
                            const flag = specFlag(spec.value);
                            return (
                              <div key={`${spec.label}-${index}`}>
                                <dt>{spec.label}</dt>
                                <dd>
                                  {product.officialUrl && isModelSpec(spec.label) ? (
                                    <a href={product.officialUrl} target="_blank" rel="noopener noreferrer nofollow">
                                      {spec.value} <span aria-hidden="true">↗</span>
                                    </a>
                                  ) : flag ? (
                                    <span className={`${pp.specFlag} ${flag === "yes" ? pp.specFlagYes : ""}`}>
                                      <Icon size={16} d={flag === "yes" ? "M20 6L9 17l-5-5" : "M5 12h14"} />
                                      {spec.value === "-" || spec.value === "—" ? "" : spec.value}
                                    </span>
                                  ) : (
                                    spec.value
                                  )}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeInfoTab === "details" && (product.descriptionHtml || technicalOverviewHtml) && (
            <div className={pp.texts}>
              {product.descriptionHtml && (
                <div
                  className={`${pp.description} ${product.descriptionHtml.replace(/<[^>]*>/g, "").length < 260 ? pp.descriptionLead : ""}`}
                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.descriptionHtml) }}
                />
              )}
              {technicalOverviewHtml && (
                <div>
                  <h2 className={pp.subHeading}>{en ? "Technical overview" : "ტექნიკური მიმოხილვა"}</h2>
                  <div className={pp.description} dangerouslySetInnerHTML={{ __html: technicalOverviewHtml }} />
                </div>
              )}
            </div>
          )}

          {activeInfoTab === "reviews" && (
            <p className={pp.emptyTab}>{en ? "There are no reviews yet." : "მიმოხილვები ჯერ არ არის."}</p>
          )}
        </div>
      </section>

      {/* დროებით გამორთულია დამკვეთის მოთხოვნით.
      <ProductReviews productId={product.id} />
      */}

      {compatibleGroups.length > 0 && (
        <div className={styles.compatWrapper}>
          <h4 className={styles.compatTitle}>{en ? "Compatible components" : "თავსებადი კომპონენტები"}</h4>
          {compatibleGroups.map((group, gi) => (
            <ProductSection
              key={`compat-${gi}`}
              icon="/icons/Monitor.svg"
              title={group.heading}
              products={group.products}
              compact
              deferOffscreenImages
            />
          ))}
        </div>
      )}

      {alternativeProducts.length > 0 && (
        <ProductSection
          icon="/icons/Monitor.svg"
          title="ალტერნატივები"
          products={alternativeProducts}
          deferOffscreenImages
        />
      )}

      {relatedProducts.length > 0 && (
        <ProductSection
          icon="/icons/Monitor.svg"
          title="მსგავსი პროდუქტები"
          products={relatedProducts}
          flush
          fixedCardSize
          deferOffscreenImages
        />
      )}

      {accessoryProducts.length > 0 && (
        <ProductSection
          icon="/icons/Monitor.svg"
          title="აქსესუარები"
          products={accessoryProducts}
          deferOffscreenImages
        />
      )}

      {upsellProducts.length > 0 && (
        <ProductSection
          icon="/icons/Monitor.svg"
          title="დაამატე შეკვეთას"
          products={upsellProducts}
          deferOffscreenImages
        />
      )}

      <div ref={mobilePurchaseBarRef} className={styles.mobilePurchaseBar}>
        <div className={styles.mobilePriceBlock}>
          <div className={styles.mobilePrices}>
            <span className={styles.mobileNewPrice}>
              {(configuredPrice ?? product.pricing.effectivePrice).toFixed(2)} ₾
            </span>
            {oldPrice && (
              <span className={styles.mobileOldPrice}>{oldPrice.toFixed(2)} ₾</span>
            )}
          </div>
          <span className={styles.mobileMonthlyPrice}>
            {en ? "from" : "თვეში:"} {Math.ceil((configuredPrice ?? product.pricing.effectivePrice) / 24)}₾ {en ? "/ month" : "-დან"}
          </span>
        </div>
        <label className={`${styles.quantityPicker} ${styles.mobileQuantityPicker}`}>
          <span>{en ? "Quantity" : "რაოდენობა"}</span>
          <span className={styles.quantityControl}>
            <button type="button" onClick={() => updateQuantity(quantity - 1)} disabled={quantity <= 1 || !isAvailable} aria-label={en ? "Decrease quantity" : "რაოდენობის შემცირება"}>−</button>
            <input type="text" inputMode="numeric" pattern="[0-9]*" value={quantityInput} onFocus={(event) => event.currentTarget.select()} onChange={(event) => handleQuantityInput(event.target.value)} onBlur={commitQuantityInput} onWheel={(event) => event.currentTarget.blur()} aria-label={en ? "Product quantity" : "პროდუქტის რაოდენობა"} />
            <button type="button" onClick={() => updateQuantity(quantity + 1)} disabled={quantity >= maxQuantity || !isAvailable} aria-label={en ? "Increase quantity" : "რაოდენობის გაზრდა"}>+</button>
          </span>
        </label>

        <div className={styles.mobilePurchaseActions}>
          <button type="button" className={`${styles.mobileRoundAction} ${isCompared ? styles.mobileRoundActionActive : ""}`} onClick={handleCompare} aria-label={en ? "Compare" : "შედარება"} aria-pressed={isCompared}>
            <img src="/icons/Arrows.svg" alt="" />
          </button>
          <button type="button" className={styles.mobileRoundAction} onClick={handleAddToCart} disabled={!isAvailable || configuredPrice != null} aria-label={en ? "Add to cart" : "კალათაში დამატება"}>
            <img src="/icons/Cart.svg" alt="" />
          </button>
          <button type="button" className={styles.mobileBuyButton} onClick={handleBuyNow} disabled={!isAvailable || configuredPrice != null}>
            {isAvailable ? (en ? "Buy" : "ყიდვა") : (en ? "Out of stock" : "ამოწურულია")}
          </button>
        </div>
      </div>
    </div>
  );
}
