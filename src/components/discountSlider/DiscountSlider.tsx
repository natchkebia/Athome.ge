"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./DiscountSlider.module.scss";
import {
  getStorefrontBanners,
  StorefrontBanner,
  StorefrontPromotionBanner,
} from "@/lib/api/storefront";
import { img } from "@/lib/media/img";
import { normalizeMediaUrl } from "@/lib/storefront/products";

type DiscountSliderProps = {
  banners?: StorefrontPromotionBanner[];
};

export default function DiscountSlider({
  banners: providedBanners,
}: DiscountSliderProps) {
  const [fetchedBanners, setFetchedBanners] = useState<StorefrontBanner[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (providedBanners) return;

    let isMounted = true;

    getStorefrontBanners("promotional")
      .then((items) => {
        if (!isMounted) return;

        setFetchedBanners(
          [...items].sort((a, b) => a.sortOrder - b.sortOrder)
        );
        setCurrentIndex(0);
      })
      .catch(() => {
        if (isMounted) setFetchedBanners([]);
      });

    return () => {
      isMounted = false;
    };
  }, [providedBanners]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 1100px)");

    const updateIsMobile = () => {
      setIsMobile(mediaQuery.matches);
    };

    updateIsMobile();
    mediaQuery.addEventListener("change", updateIsMobile);

    return () => {
      mediaQuery.removeEventListener("change", updateIsMobile);
    };
  }, []);

  const promotionBanners = providedBanners ?? fetchedBanners;
  const slideCount = promotionBanners.length;
  const currentPromotion = promotionBanners[currentIndex % (slideCount || 1)];
  const promotionImage = useMemo(() => {
    if (!currentPromotion) return "";

    const mobileImageUrl =
      "mobileImageUrl" in currentPromotion
        ? currentPromotion.mobileImageUrl
        : undefined;

    return isMobile && mobileImageUrl
      ? img(normalizeMediaUrl(mobileImageUrl, ""), 1200)
      : img(normalizeMediaUrl(currentPromotion.imageUrl, ""), isMobile ? 1200 : 800);
  }, [currentPromotion, isMobile]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev === 0 ? slideCount - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev === slideCount - 1 ? 0 : prev + 1));
  };

  const handleDotClick = (index: number) => {
    setCurrentIndex(index);
  };

  // ავტომატური ცვლა — ყოველ 5 წამში შემდეგი სლაიდი (ხელით ცვლა აზუსტებს ტაიმერს).
  useEffect(() => {
    if (slideCount <= 1) return;

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev === slideCount - 1 ? 0 : prev + 1));
    }, 5000);

    return () => window.clearInterval(timer);
  }, [currentIndex, slideCount]);

  if (!currentPromotion || !promotionImage) {
    return null;
  }

  return (
    <div
      className={`${styles.sliderContainer} ${styles.promotionContainer}`}
      style={{
        backgroundImage: `url(${promotionImage})`,
      }}
    >
      {currentPromotion.linkUrl?.trim() && <a className={styles.slideLink} href={currentPromotion.linkUrl} aria-label={currentPromotion.title?.trim() || "Promotion"} />}
      {currentPromotion.title?.trim() && <h3 className={styles.title}>{currentPromotion.title}</h3>}
      <div className={styles.sliderContent}>
        <button type="button" aria-label="Previous promotion" onClick={handlePrev} className={`${styles.arrow} ${styles.left}`}>&#10094;</button>
        {(currentPromotion.subtitle?.trim() || currentPromotion.ctaLabel?.trim()) && (
          currentPromotion.linkUrl?.trim() ? <a className={styles.promotionLink} href={currentPromotion.linkUrl}>
            {currentPromotion.subtitle?.trim() && <span>{currentPromotion.subtitle}</span>}
            {currentPromotion.ctaLabel?.trim() && <strong>{currentPromotion.ctaLabel}</strong>}
          </a> : <div className={styles.promotionLink}>
            {currentPromotion.subtitle?.trim() && <span>{currentPromotion.subtitle}</span>}
            {currentPromotion.ctaLabel?.trim() && <strong>{currentPromotion.ctaLabel}</strong>}
          </div>
        )}
        <button type="button" aria-label="Next promotion" onClick={handleNext} className={`${styles.arrow} ${styles.right}`}>&#10095;</button>
      </div>

      <div className={styles.dots}>
        {Array.from({ length: slideCount }).map((_, index) => (
          <button
            type="button"
            aria-label={`Promotion ${index + 1}`}
            aria-pressed={currentIndex % slideCount === index}
            key={index}
            onClick={() => handleDotClick(index)}
            className={`${styles.dot} ${
              currentIndex === index ? styles.active : ""
            }`}
          />
        ))}
      </div>
    </div>
  );
}
