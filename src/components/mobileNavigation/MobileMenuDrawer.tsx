"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiMenu, FiChevronRight, FiX, FiArrowLeft } from "react-icons/fi";
import { getStorefrontCategories, type StorefrontCategory } from "@/lib/api/storefront";
import { localizedPath, LOCALE_COOKIE, type StorefrontLocale } from "@/lib/i18n/locale";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { MOBILE_NAVIGATION, mobileCategoryTree, type MobileCategoryNode } from "./navigation";
import CategoryMenuImage from "./CategoryMenuImage";
import { HEADER_CONTACTS } from "@/components/contact/Contact";
import styles from "./MobileMenuDrawer.module.scss";

type Props = { categories: StorefrontCategory[]; onClose: () => void };

export default function MobileMenuDrawer({ categories: providedCategories, onClose }: Props) {
  const locale = useStorefrontLocale();
  const pathname = usePathname();
  const en = locale === "en";
  const dialog = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"menu" | "categories">("menu");
  const [trail, setTrail] = useState<MobileCategoryNode[]>([]);
  const [categories, setCategories] = useState(providedCategories);
  const [loading, setLoading] = useState(providedCategories.length === 0);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const tree = mobileCategoryTree(categories);
  const current = trail[trail.length - 1];
  const nodes = current?.children ?? tree;

  useEffect(() => {
    if (providedCategories.length) { setCategories(providedCategories); setLoading(false); return; }
    let active = true;
    setLoading(true);
    setFailed(false);
    getStorefrontCategories().then(data => { if (active) setCategories(data); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [providedCategories, retry, locale]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const elements = Array.from(dialog.current?.querySelectorAll<HTMLElement>('a[href], button, select') ?? []).filter(element => !element.hasAttribute("disabled") && element.getClientRects().length > 0);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", handleKey);
    return () => { document.removeEventListener("keydown", handleKey); previousFocus?.focus(); };
  }, [onClose]);

  function openCategories() { setView("categories"); setTrail([]); }
  function changeLanguage(next: StorefrontLocale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    window.location.assign(localizedPath(pathname, next) + window.location.search);
  }

  return createPortal(<div className={styles.overlay}>
    <button type="button" className={styles.backdrop} aria-label={en ? "Close menu overlay" : "მენიუს ფონის დახურვა"} onClick={onClose} tabIndex={-1} />
    <div className={styles.drawer} ref={dialog} role="dialog" aria-modal="true" aria-label={en ? "Main menu" : "მთავარი მენიუ"} id="mobile-main-menu">
      <header className={styles.header}>
        <Link href={localizedPath("/", locale)} onClick={onClose} aria-label={en ? "Home" : "მთავარი"}><img src="/icons/Logo.svg" alt="at home" /></Link>
        <button type="button" onClick={onClose} aria-label={en ? "Close menu" : "მენიუს დახურვა"}><FiX aria-hidden="true" /></button>
      </header>
      <div className={styles.body} key={`${view}-${current?.slug ?? "root"}`}>
        {view === "menu" ? <>
          <button type="button" className={styles.categoriesButton} onClick={openCategories}><FiMenu aria-hidden="true" /><span>{en ? "Categories" : "კატეგორიები"}</span><FiChevronRight aria-hidden="true" /></button>
          <nav className={styles.menuLinks} aria-label={en ? "Store pages" : "მაღაზიის გვერდები"}>
            {MOBILE_NAVIGATION.map(({ href, icon: Icon, ...labels }) => <Link key={href} href={localizedPath(href, locale)} onClick={onClose} className={href === "/configurator" ? styles.featured : undefined} aria-current={pathname.replace(/^\/en(?=\/|$)/, "") === href ? "page" : undefined}>
              <Icon aria-hidden="true" /><span>{labels[locale]}</span>
            </Link>)}
          </nav>
        </> : <>
          <button type="button" className={styles.back} onClick={() => trail.length ? setTrail(trail.slice(0, -1)) : setView("menu")}><FiArrowLeft aria-hidden="true" /><span>{current?.name ?? (en ? "Categories" : "კატეგორიები")}</span></button>
          {loading && <p role="status">{en ? "Loading categories…" : "კატეგორიები იტვირთება…"}</p>}
          {failed && <div role="alert"><p>{en ? "Could not load categories." : "კატეგორიები ვერ ჩაიტვირთა."}</p><button type="button" className={styles.retry} onClick={() => setRetry(value => value + 1)}>{en ? "Retry" : "ხელახლა ცდა"}</button></div>}
          {!loading && !failed && <nav className={`${styles.categoryLinks} ${current ? styles.categoryGrid : ""}`} aria-label={en ? "Product categories" : "პროდუქტის კატეგორიები"}>
            {current && <Link className={styles.allProducts} href={localizedPath(`/products/${encodeURIComponent(current.slug)}`, locale)} onClick={onClose}>{en ? "View all products" : "ყველა პროდუქტის ნახვა"}<FiChevronRight aria-hidden="true" /></Link>}
            {nodes.map(node => {
              const identity = <span className={styles.categoryIdentity}>
                <CategoryMenuImage key={`${node.slug}-${node.imageUrl ?? ""}-${node.iconUrl ?? ""}`} node={node} root={!current} />
                {!current && <span>{node.name}</span>}
              </span>;
              return node.children.length
                ? <button key={node.slug} aria-label={node.name} className={current ? styles.categoryTile : undefined} type="button" onClick={() => setTrail([...trail, node])}>{identity}<FiChevronRight aria-hidden="true" /></button>
                : <Link key={node.slug} aria-label={node.name} className={current ? styles.categoryTile : undefined} href={localizedPath(`/products/${encodeURIComponent(node.slug)}`, locale)} onClick={onClose}>{identity}<FiChevronRight aria-hidden="true" /></Link>;
            })}
            {!nodes.length && !current && <p>{en ? "No categories available." : "კატეგორიები ამჟამად მიუწვდომელია."}</p>}
          </nav>}
        </>}
      </div>
      <footer className={styles.footer}>
        {HEADER_CONTACTS.map(contact => <a key={contact.href} href={contact.href}>{contact.label}</a>)}
        <label>{en ? "Language:" : "ენა:"} <select aria-label={en ? "Menu language" : "მენიუს ენა"} value={locale} onChange={event => changeLanguage(event.target.value as StorefrontLocale)}><option value="ka">ქართული</option><option value="en">English</option></select></label>
      </footer>
    </div>
  </div>, document.body);
}
