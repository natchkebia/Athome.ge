"use client";

import { useEffect, useState } from "react";
import { FaWhatsapp } from "react-icons/fa6";
import { getGeneralWhatsAppNumber } from "@/lib/api/whatsapp";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import styles from "./WhatsAppContactLink.module.scss";

type Props = {
  locale?: "ka" | "en";
  message?: string;
  /** #25: product/category number from the API; null/omitted → general number (GET whatsapp-number). */
  number?: string | null;
  variant?: "floating" | "inline";
};

export default function WhatsAppContactLink({
  locale = "ka",
  message,
  number,
  variant = "floating",
}: Props) {
  const [generalNumber, setGeneralNumber] = useState<string | null>(null);
  useEffect(() => {
    if (number) return;
    let active = true;
    void getGeneralWhatsAppNumber().then((value) => { if (active) setGeneralNumber(value); });
    return () => { active = false; };
  }, [number]);

  const label =
    locale === "en" ? "Message us on WhatsApp" : "დაგვიკავშირდით WhatsApp-ით";

  return (
    <a
      className={`${styles.link} ${variant === "inline" ? styles.inline : ""}`}
      href={buildWhatsAppUrl(message, number || generalNumber)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      <FaWhatsapp aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
