"use client";

import ProductSortBar from "./ProductSortBar";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import styles from "./MobileFilterToolbar.module.scss";

export type FilterChip = { id: string; label: string; onClick: () => void };

type Props = {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  disabled?: boolean;
  applied?: FilterChip[];
  quick?: FilterChip[];
  sort: string;
  onSort: (sort: string) => void;
};

export default function MobileFilterToolbar({ title, count, open, onToggle, disabled, applied = [], quick = [], sort, onSort }: Props) {
  const en = useStorefrontLocale() === "en";
  return <section className={styles.toolbar} aria-label={en ? "Product filters and sorting" : "პროდუქტების ფილტრი და დალაგება"}>
    <div className={styles.heading}><h1>{title}</h1><span>{count} {en ? "products" : "პროდუქტი"}</span></div>
    <div className={styles.controls}>
      <button type="button" className={styles.filterButton} onClick={event => {
        if (!open) event.currentTarget.closest("section")?.parentElement?.scrollIntoView({ block: "start", behavior: "smooth" });
        onToggle();
      }} disabled={disabled} aria-expanded={open}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h10m4 0h2M4 12h4m4 0h8M4 18h12m4 0h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
        {en ? "Filter" : "ფილტრი"}
        {applied.length > 0 && <span className={styles.count}>{applied.length}</span>}
      </button>
      <ProductSortBar mobile filters={{ sort }} onChange={({ sort: next }) => next && onSort(next)} />
    </div>
    {(applied.length > 0 || quick.length > 0) && <div className={styles.chips} aria-label={en ? "Quick filters" : "სწრაფი ფილტრები"}>
      {applied.map(chip => <button key={chip.id} type="button" className={styles.applied} onClick={chip.onClick} aria-label={en ? `Remove ${chip.label}` : `${chip.label} — მოხსნა`}>
        {chip.label}<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
      </button>)}
      {quick.map(chip => <button key={chip.id} type="button" onClick={chip.onClick}>{chip.label}</button>)}
    </div>}
  </section>;
}
