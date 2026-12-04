import Link from "next/link";
import type { StorefrontCategory } from "@/lib/api/storefront";
import type { StorefrontLocale } from "@/lib/i18n/locale";
import { img, imgSrcset } from "@/lib/media/img";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import styles from "./ComputerPurposes.module.scss";

// Consoles are a computers subcategory but are not shown in "Choose by purpose".
const HIDDEN_SLUGS = new Set(["satamasho-konsolebi"]);

// Launched categories always link, even if a cached stock count briefly reads 0.
const LAUNCHED_SLUGS = new Set(["kompiuteruli-setebi"]);

type Props = {
  categories: StorefrontCategory["subCategories"];
  counts: Record<string, number | null>;
  locale: StorefrontLocale;
};

export default function ComputerPurposes({ categories: allCategories, counts, locale }: Props) {
  const en = locale === "en";
  const categories = allCategories.filter((category) => !HIDDEN_SLUGS.has(category.slug));
  if (!categories.length) return null;
  return <section className={styles.section} aria-labelledby="computer-purpose-title">
    <h2 id="computer-purpose-title">{en ? "Choose by purpose" : "აირჩიე დანიშნულებით"}</h2>
    <p className={styles.subtitle}>{en ? "Prebuilt computers and sets" : "მზა კომპიუტერები და სეტები"}</p>
    <div className={styles.grid}>
      {categories.map((category, index) => {
        const count = counts[category.slug];
        const linked = count !== 0 || LAUNCHED_SLUGS.has(category.slug);
        // The image appears as soon as the backend returns imageUrl (admin upload).
        const imageUrl = category.imageUrl ? normalizeMediaUrl(category.imageUrl) : "";
        const content = <>
          <div className={styles.text}>
            <h3>{category.name.replace(/-/g, " ")}</h3>
            <p>{!linked ? (en ? "Coming soon" : "მალე დაემატება") : typeof count === "number" && count > 0
              ? `${count} ${en ? "products" : "პროდუქტი"}` : (en ? "Explore category" : "კატეგორიის ნახვა")}</p>
            {linked && <span className={styles.action}>{en ? "View" : "ნახვა"} <span aria-hidden="true">→</span></span>}
          </div>
          {imageUrl && <img src={img(imageUrl, 600)} srcSet={imgSrcset(imageUrl, 600) || undefined} alt="" loading="lazy" decoding="async" />}
        </>;
        const className = `${styles.card} ${styles[`tone${index % 3}`]}`;
        return linked
          ? <Link key={category.slug} className={className} href={`/products/${category.slug}`}>{content}</Link>
          : <div key={category.slug} className={className}>{content}</div>;
      })}
    </div>
  </section>;
}
