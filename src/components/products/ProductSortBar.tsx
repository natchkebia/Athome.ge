"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ProductSortBar.module.scss";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";

interface ProductSortBarProps {
  mobile?: boolean;
  filters: {
    sort: string;
  };
  onChange: (values: Partial<ProductSortBarProps["filters"]>) => void;
}

export default function ProductSortBar({
  filters,
  onChange,
  mobile = false,
}: ProductSortBarProps) {
  const en = useStorefrontLocale() === "en";
  const sortOptions = [
    { value: "default", label: mobile ? (en ? "Default" : "ნაგულისხმევი") : (en ? "All" : "ყველა") },
    { value: "newest", label: en ? "Newest" : "უახლესი" },
    { value: "best-selling", label: en ? "Best selling" : "გაყიდვადი" },
    { value: "price-asc", label: en ? "Price: low to high" : "ფასი: ზრდადობით" },
    { value: "price-desc", label: en ? "Price: high to low" : "ფასი: კლებადობით" },
    { value: "a-z", label: "A-Z" },
    { value: "z-a", label: "Z-A" },
  ];

  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const handleSelect = (value: string) => {
    onChange({ sort: value });
    setOpen(false);
  };

  const activeLabel =
    sortOptions.find((o) => o.value === filters.sort)?.label || (en ? "Sort" : "დალაგება");

  return (
    <div className={`${styles.controls} ${mobile ? styles.mobile : ""}`} ref={dropdownRef} onKeyDown={event => event.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        className={styles.dropBtn}
        onClick={() => setOpen((prev) => !prev)}
      >
        {mobile && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>}
        {mobile ? <span>{activeLabel}</span> : activeLabel}
        {!mobile && (open ? (
          <img src="/icons/Arrow-up.svg" alt="Arrow-up"/>
        ) : (
          <img src="/icons/Arrow-down.svg" alt="Arrow-down" className={styles.firstButton}/>
        ))}
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          {sortOptions.map((opt) => mobile ? (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={filters.sort === opt.value}
              key={opt.value}
              className={`${styles.option} ${
                filters.sort === opt.value ? styles.active : ""
              }`}
              onClick={() => handleSelect(opt.value)}
            >
              {opt.label}
            </button>
          ) : (
            <div key={opt.value} className={`${styles.option} ${filters.sort === opt.value ? styles.active : ""}`} onClick={() => handleSelect(opt.value)}>
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
