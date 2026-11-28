"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import DOMPurify from "isomorphic-dompurify";
import styles from "./ProductDetail.module.scss";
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

export interface ProductDetailProps {
  product: StorefrontProductDetail;
  routeCategory?: string;
  routeSlug?: string;
}

type ProductInfoTab = "additional" | "details" | "reviews";

export default function ProductDetail({
  product,
  routeCategory,
  routeSlug,
}: ProductDetailProps) {
  const en = useStorefrontLocale() === "en";
  const [activeInfoTab, setActiveInfoTab] =
    useState<ProductInfoTab>("additional");
  const [showFullShortDescription, setShowFullShortDescription] = useState(false);
  const [configuredPrice, setConfiguredPrice] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [quantityInput, setQuantityInput] = useState("1");
  const [quotedParts, setQuotedParts] = useState<PrebuiltPart[] | null>(null);
  const [dealPricing, setDealPricing] = useState<{
    referencePrice: number;
    effectivePrice: number;
    discountPercent?: number;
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

  const { addToCart } = useCommerce();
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
            label: `${field.label}:`,
            value: field.value || "-",
          })),
        }))
    .filter((group) => Boolean(group.name) && group.fields.length > 0);
  const specifications = specGroups.flatMap((group) => group.fields);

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
  const discountPercent = oldPrice
    ? Math.ceil(((oldPrice - currentPrice) / oldPrice) * 100)
    : 0;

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
    setActiveInfoTab("additional");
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

  // "დამატება" — ამატებს კალათაში, სურათი კალათისკენ ფრინავს, აჩვენებს დადასტურებას.
  const handleAddToCart = async (event: React.MouseEvent) => {
    if (!isAvailable) return;
    const sourceEl = event.currentTarget as HTMLElement;
    cacheInfo();
    flyToTarget(sourceEl, galleryImages[0].url, "cart");
    await addToCart(product.id, quantity);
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

  return (
    <div className={styles.mainContainer} data-product-detail="true">
      <div
        className={`${styles.container} ${
          !isAthomePrebuilt ? styles.standardProductContainer : ""
        }`}
      >
        <ProductGallery
          images={galleryImages}
          discountPercent={discountPercent}
        />

        <div className={styles.textContainer}>
          {product.activePromotion?.promotionName && (
            <div className={styles.promotionBadge}>
              {product.activePromotion.promotionName}
            </div>
          )}
          <div>
            <h2 className={styles.title}>{product.name}</h2>
            {product.shortDescription && (
              <div className={styles.shortDescriptionWrapper}>
                <div
                  ref={shortDescriptionRef}
                  className={`${styles.shortDescription} ${styles.richText} ${
                    !showFullShortDescription
                      ? styles.shortDescriptionCollapsed
                      : ""
                  }`}
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRichText(product.shortDescription),
                  }}
                />
                {isShortDescriptionOverflowing && (
                  <button
                    type="button"
                    className={styles.descriptionToggle}
                    aria-expanded={showFullShortDescription}
                    onClick={() =>
                      setShowFullShortDescription((current) => !current)
                    }
                  >
                    {showFullShortDescription ? (en ? "Show less" : "ნაკლების ნახვა") : (en ? "Show more" : "მეტის ნახვა")}
                  </button>
                )}
              </div>
            )}
            <div className={styles.meta}>
              {!isAthomePrebuilt && (
                <div className={styles.stockWrapper}>
                  {en ? "Stock by location:" : "მარაგი ლოკაციების მიხედვით:"}{" "}
                  <StockCheck stockLocations={product.stockLocations ?? []} />
                </div>
              )}
              <p>
                {en ? "Product code:" : "პროდუქტის კოდი:"} <span>{product.id}</span>
              </p>
              <p>
                {en ? "Manufacturer code:" : "მწარმოებლის კოდი:"}<span> {product.sku}</span>
              </p>
              <p>
                {en ? "Brand:" : "ბრენდი:"}{" "}
                <Link href={`/products/brand/${encodeURIComponent(product.brand.slug)}`}>
                  {product.brand.name}
                </Link>
              </p>
              {product.model && (
                <p>
                  {en ? "Model:" : "მოდელი:"}{" "}
                  {product.officialUrl ? (
                    <a
                      href={product.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {product.model} <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <span>{product.model}</span>
                  )}
                </p>
              )}
              <p>
                {en ? "Type:" : "ტიპი:"}{" "}
                <Link
                  href={`/products/${encodeURIComponent(
                    product.subCategory?.slug || product.category.slug
                  )}`}
                >
                  {product.subCategory?.name || product.category.name}
                </Link>
              </p>
            </div>
          </div>

          <div className={styles.priceWrapper}>
            <div className={styles.prices}>
              <div className={styles.priceContainer}>
                <span className={styles.newPrice}>
                  {(configuredPrice ?? currentPrice).toFixed(2)} ₾
                </span>
                {oldPrice && (
                  <span className={styles.oldPrice}>
                    {oldPrice.toFixed(2)} ₾
                  </span>
                )}
              </div>
              <div className={styles.purchaseTopActions}>
                <label className={styles.quantityPicker}>
                  <span>{en ? "Quantity" : "რაოდენობა"}</span>
                  <span className={styles.quantityControl}>
                    <button type="button" onClick={() => updateQuantity(quantity - 1)} disabled={quantity <= 1 || !isAvailable} aria-label={en ? "Decrease quantity" : "რაოდენობის შემცირება"}>−</button>
                    <input type="text" inputMode="numeric" pattern="[0-9]*" value={quantityInput} onFocus={(event) => event.currentTarget.select()} onChange={(event) => handleQuantityInput(event.target.value)} onBlur={commitQuantityInput} onWheel={(event) => event.currentTarget.blur()} aria-label={en ? "Product quantity" : "პროდუქტის რაოდენობა"} />
                    <button type="button" onClick={() => updateQuantity(quantity + 1)} disabled={quantity >= maxQuantity || !isAvailable} aria-label={en ? "Increase quantity" : "რაოდენობის გაზრდა"}>+</button>
                  </span>
                </label>
                <button
                  className={`${styles.buyNowButton} ${configuredPrice != null ? styles.buyNowButtonConfigured : ""}`}
                  onClick={handleBuyNow}
                  disabled={!isAvailable || configuredPrice != null}
                >
                  {configuredPrice != null ? (en ? "Use configured cart button" : "გამოიყენეთ კონფიგურაციის ღილაკი") : isAvailable ? (en ? "Buy now" : "ყიდვა") : (en ? "Out of stock" : "ამოწურულია")}
                </button>
              </div>
            </div>

            <div className={styles.actions}>
              <button className={styles.buyBtn} onClick={handleAddToCart} disabled={!isAvailable || configuredPrice != null}>
                <img src="/icons/Cart.svg" alt="Cart.svg" />
                <span>{configuredPrice != null ? (en ? "Configured below" : "კონფიგურაცია ქვემოთაა") : isAvailable ? (en ? "Add to cart" : "დამატება") : (en ? "Out of stock" : "ამოწურულია")}</span>
              </button>
              <button
                className={`${styles.cartBtn} ${
                  isCompared ? styles.cartBtnActive : ""
                }`}
                onClick={handleCompare}
                aria-pressed={isCompared}
              >
                <img src="/icons/Arrows.svg" alt="Arrows.svg" />
                <span>{isCompared ? (en ? "In comparison" : "შედარებაშია") : (en ? "Compare" : "შედარება")}</span>
              </button>
            </div>

            <div className={styles.paymentOptions} aria-label={en ? "Installment banks" : "განვადების ბანკები"}>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "Pay by card" : "ბარათით გადახდა"}</legend>
                <div className={styles.cardPaymentLogos}>
                  <img src="/icons/Bank_of_Georgia.svg" alt={en ? "Bank of Georgia" : "საქართველოს ბანკი"} />
                  <span className={styles.mastercardMark} aria-label="Mastercard"><i /><i /></span>
                  <strong>VISA</strong>
                  <small>AMEX</small>
                </div>
              </fieldset>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "Pay by card" : "ბარათით გადახდა"}</legend>
                <img src="/icons/Tbc.svg" alt={en ? "TBC Bank" : "თიბისი ბანკი"} />
              </fieldset>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "Installment" : "განვადება"}</legend>
                <img src="/icons/Bank_of_Georgia.svg" alt={en ? "Bank of Georgia" : "საქართველოს ბანკი"} />
              </fieldset>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "Installment" : "განვადება"}</legend>
                <img src="/icons/Tbc.svg" alt={en ? "TBC Bank" : "თიბისი ბანკი"} />
              </fieldset>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "TBC Bank split payment" : "TBC ბანკის განაწილება"}</legend>
                <div className={styles.tbcSplitLogo}>
                  <span className={styles.tbcMark}>
                    <img src="/icons/Tbc.svg" alt="" />
                  </span>
                  <span className={styles.tbcSplitText}>
                    <span>{en ? "TBC Bank" : "თიბისი ბანკი"}</span>
                    <strong>{en ? "Split payment" : "განაწილება"}</strong>
                  </span>
                </div>
              </fieldset>
              <fieldset className={styles.paymentOption}>
                <legend>{en ? "Installment" : "განვადება"}</legend>
                <img src="/icons/kredo.svg" alt={en ? "Credo Bank" : "კრედო ბანკი"} />
              </fieldset>
            </div>

          </div>
        </div>
      </div>

      {isAthomePrebuilt && (
        <PrebuiltConfigurator
          productId={product.id}
          onConfiguredPrice={setConfiguredPrice}
          onQuotedPartsChange={setQuotedParts}
        />
      )}

      <section className={styles.productInfoTabs}>
        <div className={styles.tabList} role="tablist" aria-label={en ? "Product information" : "პროდუქტის ინფორმაცია"}>
          {([
            ["additional", en ? "Additional information" : "დამატებითი ინფორმაცია"],
            ["details", en ? "Product details" : "პროდუქტის დეტალები"],
            ["reviews", `${en ? "Reviews" : "მიმოხილვა"} (${product.ratingCount ?? 0})`],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeInfoTab === tab}
              aria-controls={`product-info-panel-${tab}`}
              id={`product-info-tab-${tab}`}
              className={`${styles.tabButton} ${activeInfoTab === tab ? styles.activeTab : ""}`}
              onClick={() => setActiveInfoTab(tab)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className={styles.tabPanel}
          role="tabpanel"
          id={`product-info-panel-${activeInfoTab}`}
          aria-labelledby={`product-info-tab-${activeInfoTab}`}
        >
          {activeInfoTab === "additional" && specifications.length > 0 && (
            <div className={styles.specsSection}>
              <table>
                <tbody>
                  {specifications.map((spec, index) => (
                    <tr key={`${spec.label}-${index}`}>
                      <th>{spec.label}</th>
                      <td>
                        {product.officialUrl && isModelSpec(spec.label) ? (
                          <a
                            className={styles.officialModelLink}
                            href={product.officialUrl}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                          >
                            {spec.value} <span aria-hidden="true">↗</span>
                          </a>
                        ) : (
                          spec.value
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {activeInfoTab === "additional" && specifications.length === 0 && (
            <p className={styles.emptyTab}>{en ? "Additional information is not available." : "დამატებითი ინფორმაცია არ არის დამატებული."}</p>
          )}

          {activeInfoTab === "details" && (
            <div className={styles.detailsPanel}>
              {product.descriptionHtml && (
                <div className={styles.richText} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.descriptionHtml) }} />
              )}
              {(technicalOverviewHtml || boxContents.length > 0) && (
                <div className={styles.infoBlocks}>
                  {technicalOverviewHtml && (
                    <div className={styles.infoCard}>
                      <h4>{en ? "Technical overview" : "ტექნიკური მიმოხილვა"}</h4>
                      <div
                        className={styles.richText}
                        dangerouslySetInnerHTML={{ __html: technicalOverviewHtml }}
                      />
                    </div>
                  )}
                  {boxContents.length > 0 && <div className={styles.infoCard}><h4>{en ? "What's in the box" : "შეფუთვის შემადგენლობა"}</h4><ul>{boxContents.map((item, i) => <li key={`bc-${i}`}>{item}</li>)}</ul></div>}
                </div>
              )}
              {!product.descriptionHtml && !technicalOverviewHtml && boxContents.length === 0 && (
                <p className={styles.emptyTab}>{en ? "Product details are not available." : "პროდუქტის დეტალები არ არის დამატებული."}</p>
              )}
            </div>
          )}

          {activeInfoTab === "reviews" && (
            <p className={styles.emptyTab}>{en ? "There are no reviews yet." : "მიმოხილვები ჯერ არ არის."}</p>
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
