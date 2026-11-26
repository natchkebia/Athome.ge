"use client";

import Link from "next/link";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { localizedPath } from "@/lib/i18n/locale";
import { MOBILE_NAVIGATION } from "./navigation";
import styles from "./MobileQuickLinks.module.scss";

export default function MobileQuickLinks() {
  const locale = useStorefrontLocale();
  return <nav className={styles.links} aria-label={locale === "en" ? "Quick links" : "სწრაფი ბმულები"}>
    {MOBILE_NAVIGATION.map(({ href, icon: Icon, tone, ...labels }) => <Link key={href} href={localizedPath(href, locale)} className={`${styles.card} ${styles[tone]}`}>
      <span className={styles.icon}><Icon aria-hidden="true" /></span>
      <span>{labels[locale]}</span>
    </Link>)}
  </nav>;
}
