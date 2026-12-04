"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import { getAllStorefrontBrands, StorefrontBrand } from "@/lib/api/storefront";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import styles from "./brands.module.scss";
import { normalizeMediaUrl } from "@/lib/storefront/products";

const DIGITS_KEY = "0-9";

// Brands starting with a digit share one "0-9" group; everything else groups by its first letter.
function brandInitial(name: string) {
  const first = name.trim().charAt(0).toLocaleUpperCase();
  return /\d/.test(first) ? DIGITS_KEY : first;
}

// Case-insensitive match that also ignores spaces, dashes and dots ("a4 tech" finds "A4TECH").
function normalizeForSearch(value: string) {
  return value.toLocaleLowerCase().replace(/[\s\-_.]+/g, "");
}

export default function BrandsPage() {
  const en = useStorefrontLocale() === "en";
  const [brands, setBrands] = useState<StorefrontBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const items = await getAllStorefrontBrands({ sortBy: "name" });
        if (active) setBrands(items);
      } catch {
        if (active) setBrands([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const letters = useMemo(() => {
    const set = new Set(brands.map((brand) => brandInitial(brand.name)).filter(Boolean));
    return [...set].sort((a, b) => (a === DIGITS_KEY ? -1 : b === DIGITS_KEY ? 1 : a.localeCompare(b)));
  }, [brands]);

  const query = normalizeForSearch(search.trim());
  const visible = useMemo(() => {
    const matches = brands.filter((brand) =>
      (!query || normalizeForSearch(brand.name).includes(query)) &&
      (!letter || brandInitial(brand.name) === letter),
    );
    if (!query) return matches;
    // Names that start with the query come first.
    return [...matches].sort((a, b) =>
      Number(normalizeForSearch(b.name).startsWith(query)) - Number(normalizeForSearch(a.name).startsWith(query)),
    );
  }, [brands, query, letter]);

  const resetFilters = () => {
    setSearch("");
    setLetter(null);
    searchRef.current?.focus();
  };

  return (
    <>
      <Breadcrumb items={[{ label: en ? "Home" : "მთავარი გვერდი", href: "/" }, { label: en ? "Brands" : "ბრენდები" }]} />
      <main className={`${styles.page} site-wrapper`}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <h1>{en ? "Brands" : "ბრენდები"}</h1>
            <p>{en ? `${brands.length} brands` : `${brands.length} ბრენდი`}</p>
          </div>

          <div className={styles.searchBox} role="search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setSearch("")}
              placeholder={en ? "Search for a brand, e.g. Logitech" : "მოძებნე ბრენდი, მაგ. Logitech"}
              aria-label={en ? "Search brands" : "ბრენდის ძიება"}
              autoComplete="off"
              enterKeyHint="search"
            />
            {search && (
              <button type="button" className={styles.clearButton} onClick={() => { setSearch(""); searchRef.current?.focus(); }} aria-label={en ? "Clear search" : "ძიების გასუფთავება"}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            )}
          </div>
        </header>

        {!loading && letters.length > 1 && (
          <nav className={styles.letters} aria-label={en ? "Filter brands by letter" : "ბრენდები ასოს მიხედვით"}>
            <button type="button" aria-pressed={letter === null} onClick={() => setLetter(null)}>
              {en ? "All" : "ყველა"}
            </button>
            {letters.map((item) => (
              <button type="button" key={item} aria-pressed={letter === item} onClick={() => setLetter(letter === item ? null : item)}>
                {item}
              </button>
            ))}
          </nav>
        )}

        {!loading && (query || letter) && (
          <p className={styles.resultInfo} aria-live="polite">
            {en ? `Found: ${visible.length}` : `ნაპოვნია: ${visible.length}`}
          </p>
        )}

        {loading ? (
          <AtHomeLoader variant="page" />
        ) : (
          <div className={styles.grid}>
            {visible.map((brand) => (
              <Link href={`/products/brand/${brand.slug}`} key={brand.slug} className={styles.card}>
                {brand.isFeatured && <span className={styles.featured}>{en ? "Featured" : "რჩეული"}</span>}
                <div className={styles.logo}>
                  {brand.logoUrl ? <img src={normalizeMediaUrl(brand.logoUrl)} alt={brand.name} loading="lazy" decoding="async" /> : <strong>{brand.name.slice(0, 2)}</strong>}
                </div>
                <h2>{brand.name}</h2>
                <p className={styles.counts}>
                  <span>{en ? `${brand.productCount} products` : `${brand.productCount} პროდუქტი`}</span>
                  <span aria-hidden="true">·</span>
                  <span className={styles.stock}>{en ? `${brand.inStockCount} in stock` : `${brand.inStockCount} მარაგში`}</span>
                </p>
              </Link>
            ))}
          </div>
        )}

        {!loading && visible.length === 0 && (
          <div className={styles.empty}>
            <p>{en ? "No brands found" : "ბრენდი ვერ მოიძებნა"}</p>
            <button type="button" onClick={resetFilters}>{en ? "Show all brands" : "ყველა ბრენდის ნახვა"}</button>
          </div>
        )}
      </main>
    </>
  );
}
