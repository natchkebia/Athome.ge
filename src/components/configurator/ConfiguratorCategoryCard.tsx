import styles from "./Configurator.module.scss";
import Link from "next/link";
import ProductThumb, { LOGO_FALLBACK } from "./ProductThumb";
import {
  ConfiguratorCategory,
  SelectedConfiguratorProduct,
} from "./configuratorTypes";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";

const EN_TITLES: Record<string, string> = {
  პროცესორი: "Processor", "დედა დაფა": "Motherboard", "ოპერატიული მეხსიერება": "Memory",
  ვიდეოკარტა: "Graphics card", ვიდეობარათი: "Graphics card", "კვების ბლოკი": "Power supply",
  "პროცესორის გამაგრილებელი": "CPU cooler", ქეისი: "Case", "მყარი დისკი": "Hard drive",
  "პროცესორის ქულერი (ჰაერის)": "Air CPU cooler", "თხევადი გაგრილება": "Liquid cooling",
  "SSD მეხსიერება": "SSD storage", "ქეისის ქულერი": "Case fan", "სისტემის ლიცენზია": "System license",
  მონიტორი: "Monitor", ყურსასმენი: "Headset", კლავიატურა: "Keyboard", მაუსი: "Mouse",
  მიკროფონი: "Microphone", დინამიკი: "Speakers", მაუსპადი: "Mouse pad",
};

type Props = {
  category: ConfiguratorCategory;
  selectedProducts: SelectedConfiguratorProduct[];
  onClick: () => void;
  onRemove: () => void;
  disabled?: boolean;
  restrictionMessage?: string;
  compatibilityIssue?: string;
};

export default function ConfiguratorCategoryCard({
  category,
  selectedProducts,
  onClick,
  onRemove,
  disabled = false,
  restrictionMessage,
  compatibilityIssue,
}: Props) {
  const en = useStorefrontLocale() === "en";
  const title = en ? EN_TITLES[category.title] ?? category.title : category.title;
  const totalQuantity = selectedProducts.reduce(
    (sum, product) => sum + product.quantity,
    0
  );

  const totalPrice = selectedProducts.reduce(
    (sum, product) => sum + product.price * product.quantity,
    0
  );

  const firstSelectedProduct = selectedProducts[0];
  const hasSelectedProducts = selectedProducts.length > 0;

  if (firstSelectedProduct) {
    // Selected state follows documents/product-card.html: photo fills the top,
    // label + 2-line name + meta/price below. The card reopens the modal; × removes.
    const photo = firstSelectedProduct.image && firstSelectedProduct.image !== LOGO_FALLBACK
      ? firstSelectedProduct.image
      : undefined;
    const isSingle = selectedProducts.length === 1;
    const label = isSingle
      ? (en ? "Selected model 1" : "არჩეული მოდელი 1")
      : (en ? `${selectedProducts.length} models selected` : `არჩეულია ${selectedProducts.length} მოდელი`);

    return (
      <div className={`${styles.categoryCard} ${styles.pcard} ${compatibilityIssue ? styles.categoryCardConflict : ""}`}>
        <button
          type="button"
          className={styles.pcardClose}
          onClick={onRemove}
          aria-label={en ? "Remove product" : "პროდუქტის წაშლა"}
        >
          ×
        </button>

        <div
          role="button"
          tabIndex={0}
          className={styles.pcardInner}
          aria-label={en ? `${title}: change selection` : `${title}: არჩევანის შეცვლა`}
          onClick={onClick}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onClick();
            }
          }}
        >
          <div className={styles.pcardMedia}>
            <ProductThumb
              key={firstSelectedProduct.id}
              src={photo}
              alt={firstSelectedProduct.title}
              width={400}
              fallbackSrc={category.icon}
            />
          </div>

          <div className={styles.pcardBody}>
            <span className={styles.pcardLabel} title={title}>{label}</span>
            <h3 className={styles.pcardName} title={selectedProducts.map((product) => product.title).join(" · ")}>
              {selectedProducts.map((product, index) => (
                <span key={product.id}>
                  {index > 0 && " · "}
                  {product.slug ? (
                    <Link
                      href={`/products/search/${encodeURIComponent(product.slug)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {product.title}
                    </Link>
                  ) : product.title}
                </span>
              ))}
            </h3>

            {compatibilityIssue && (
              <span className={styles.categoryIssue}>{compatibilityIssue}</span>
            )}

            <div className={styles.pcardFooter}>
              <div className={styles.pcardMeta}>
                {en ? <>Selected <b>{selectedProducts.length}</b> products</> : <>არჩეულია <b>{selectedProducts.length}</b> პროდუქტი</>}
                <br />
                {en ? <><b>{totalQuantity}</b> units total</> : <>სულ <b>{totalQuantity}</b> ერთეული</>}
              </div>
              <div className={styles.pcardPrice}>{totalPrice} ₾</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.categoryCard} ${disabled ? styles.categoryCardDisabled : ""} ${compatibilityIssue ? styles.categoryCardConflict : ""}`}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        className={styles.cardBody}
        onClick={() => {
          if (!disabled) onClick();
        }}
        onKeyDown={(event) => {
          if (disabled || event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onClick();
          }
        }}
      >
        <img src={category.icon} alt={title} width={300} height={300} />

        <h3>{title}</h3>

        {!hasSelectedProducts && <span className={styles.addText}>{en ? "Add" : "დამატება"}</span>}

        {restrictionMessage && (
          <span className={styles.cardRestriction}>{restrictionMessage}</span>
        )}
        {compatibilityIssue && (
          <span className={styles.categoryIssue}>{compatibilityIssue}</span>
        )}
      </div>
    </div>
  );
}
