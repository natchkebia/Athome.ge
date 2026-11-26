"use client";

import Link from "next/link";
import styles from "./ConfiguratorBanner.module.css";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { normalizeMediaUrl } from "@/lib/storefront/products";

/** @param {{ computerImage?: string }} props */
export default function ConfiguratorBanner({ computerImage } = {}) {
  const en = useStorefrontLocale() === "en";
  const steps = en
    ? ["Choose your components", "We check compatibility", "Assembled within 24 hours"]
    : ["აირჩიე ნაწილები", "თავსებადობას ჩვენ ვამოწმებთ", "ავაწყობთ 24 საათში"];
  return (
    <section className={styles.configuratorSection}>
      <Link href="/configurator" className={styles.banner}>
        <div className={styles.content}>
          <span className={styles.eyebrow}>{en ? "PC configurator" : "PC კონფიგურატორი"}</span>
          <h2><span className={styles.desktopTitle}>{en ? "Build your dream computer virtually" : "ააწყვე შენი ოცნების კომპიუტერი ვირტუალურად"}</span><span className={styles.mobileTitle}>{en ? "Build your dream computer" : "ააწყვე შენი ოცნების კომპიუტერი"}</span></h2>
          <p>{en ? "Your system unit will be assembled within " : "სისტემური ბლოკი იწყობა შეკვეთიდან "}<strong>{en ? "24 hours." : "24 საათში."}</strong></p>
          <ol className={styles.steps}>{steps.map((step, index) => <li key={step}><b>{index + 1}</b><span>{step}</span></li>)}</ol>
          <span className={styles.button}>{en ? "Start building" : "დაიწყე აწყობა"} <span aria-hidden="true">→</span></span>
        </div>
        <div className={styles.art} aria-hidden="true">
          <img className={styles.computer} src={normalizeMediaUrl(computerImage, "/images/configurator-parts.png")} alt="" loading="lazy" />
          <img className={styles.gpu} src="/images/gpu.webp" alt="" loading="lazy" />
          <img className={styles.ram} src="/images/ram.webp" alt="" loading="lazy" />
        </div>
      </Link>
    </section>
  );
}
