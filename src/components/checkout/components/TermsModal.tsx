"use client";

import { useEffect } from "react";
import styles from "../Step4Payment.module.scss";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { termsCopy } from "@/lib/policies";

interface TermsModalProps {
  onClose: () => void;
  onAccept: () => void;
}

export default function TermsModal({ onClose, onAccept }: TermsModalProps) {
  const locale = useStorefrontLocale();
  const copy = termsCopy[locale];
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", closeOnEscape); };
  }, [onClose]);

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="checkout-terms-title">
      <div className={styles.modal}>
        <div className={styles.modalHeading}>
          <h3 id="checkout-terms-title">{copy.title}</h3>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label={locale === "en" ? "Close terms" : "წესების დახურვა"}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className={styles.modalScroll}>
          <div className={styles.modalContent}>
            <p>{copy.intro}</p>

            {copy.sections.map((section, index) => (
              <section key={section.title}>
                <h5>{index + 1}. {section.title}</h5>
                {section.paragraphs?.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul>
                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                  </ul>
                )}
              </section>
            ))}

            <p>
              <a href="mailto:info@athome.ge">info@athome.ge</a>
              {" · "}
              <a href="tel:+995599093209">+995 599 09 32 09</a>
            </p>
          </div>
        </div>
        <button
          className={styles.modalConfirm}
          onClick={() => { onAccept(); onClose(); }}
        >
          {locale === "en" ? "I have read and agree" : "გავეცანი და ვეთანხმები"}
        </button>
      </div>
    </div>
  );
}
