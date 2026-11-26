import Link from "next/link";
import type { StorefrontCategory } from "@/lib/api/storefront";
import type { StorefrontLocale } from "@/lib/i18n/locale";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import styles from "./ComputerPurposes.module.scss";

type Props = {
  categories: StorefrontCategory["subCategories"];
  counts: Record<string, number | null>;
  locale: StorefrontLocale;
};

export default function ComputerPurposes({ categories, counts, locale }: Props) {
  const en = locale === "en";
  if (!categories.length) return null;
  return <section className={styles.section} aria-labelledby="computer-purpose-title">
    <h2 id="computer-purpose-title">{en ? "Choose by purpose" : "აირჩიე დანიშნულებით"}</h2>
    <p className={styles.subtitle}>{en ? "Prebuilt computers and consoles" : "მზა კომპიუტერები და კონსოლები"}</p>
    <div className={styles.grid}>
      {categories.map((category, index) => {
        const count = counts[category.slug];
        const content = <>
          <div className={styles.text}>
            <h3>{category.name.replace(/-/g, " ")}</h3>
            <p>{count === 0 ? (en ? "Coming soon" : "მალე დაემატება") : typeof count === "number"
              ? `${count} ${en ? "products" : "პროდუქტი"}` : (en ? "Explore category" : "კატეგორიის ნახვა")}</p>
            {count !== 0 && <span className={styles.action}>{en ? "View" : "ნახვა"} <span aria-hidden="true">→</span></span>}
          </div>
          {category.imageUrl && <img src={normalizeMediaUrl(category.imageUrl)} alt="" loading="lazy" />}
        </>;
        const className = `${styles.card} ${styles[`tone${index % 3}`]}`;
        return count === 0 ? <div key={category.slug} className={className}>{content}</div>
          : <Link key={category.slug} className={className} href={`/products/${category.slug}`}>{content}</Link>;
      })}
    </div>
  </section>;
}
