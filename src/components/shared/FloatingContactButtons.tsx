"use client";

import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import MessengerContactLink from "./MessengerContactLink";
import WhatsAppContactLink from "./WhatsAppContactLink";
import { useContactProduct } from "./ContactProductContext";
import { categoryWhatsAppMessage, productWhatsAppMessage } from "@/lib/whatsapp";
import styles from "./FloatingContactButtons.module.scss";

export default function FloatingContactButtons() {
  const locale = useStorefrontLocale();
  const { product, category } = useContactProduct();
  const en = locale === "en";
  // #25: product → its category's number; category page → that category's; elsewhere → general.
  const whatsappMessage = product
    ? productWhatsAppMessage(product.name, product.url, en)
    : category
      ? categoryWhatsAppMessage(category.name, en)
      : undefined;
  const whatsappNumber = product ? product.whatsAppNumber : category?.whatsAppNumber;

  return (
    <div className={`${styles.floatingChats} ${product ? styles.productChats : ""}`}>
      <WhatsAppContactLink locale={locale} message={whatsappMessage} number={whatsappNumber} />
      <MessengerContactLink
        context={
          product ? { type: "product", value: product.sku } : undefined
        }
        locale={locale}
        variant="floating"
        showHours={false}
      />
    </div>
  );
}
