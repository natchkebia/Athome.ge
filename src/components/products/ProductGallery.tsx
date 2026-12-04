"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ProductGallery.module.scss";
import Image from "next/image";
import { img } from "@/lib/media/img";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import ProductLightbox from "./ProductLightbox";

export type ProductGalleryImage = {
  url: string;
  altText?: string;
};

interface ProductGalleryProps {
  images: ProductGalleryImage[];
  discountPercent?: number;
  /** Pill in the top-left corner, e.g. "აწყობილი კომპიუტერი". */
  badge?: string;
  /** Heart button in the top-right corner. */
  wishlist?: { active: boolean; onToggle: () => void };
}

export default function ProductGallery({
  images,
  discountPercent = 0,
  badge,
  wishlist,
}: ProductGalleryProps) {
  const en = useStorefrontLocale() === "en";
  const [currentIndex, setCurrentIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const mainImageRef = useRef<HTMLImageElement | null>(null);
  const [initialImageLoaded, setInitialImageLoaded] = useState(false);
  const thumbnailsRef = useRef<HTMLDivElement | null>(null);
  const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const imageUrlsKey = images.map((image) => image.url).join("\u0000");

  const currentImage = images[currentIndex];
  const currentUrl = currentImage?.url ?? "";
  // F4: the main photo is large by default; no hover zoom — click opens the lightbox.
  const mainSrc = img(currentUrl, 1200);
  const mainSrcSet = `${img(currentUrl, 1200)} 1x, ${img(currentUrl, 1600)} 2x`;

  useEffect(() => {
    setCurrentIndex(0);
    setInitialImageLoaded(false);
  }, [imageUrlsKey]);

  useEffect(() => {
    const imageUrls = imageUrlsKey ? imageUrlsKey.split("\u0000") : [];
    if (!initialImageLoaded || imageUrls.length < 2) return;

    const preload = () => {
      imageUrls.forEach((url) => {
        const preloadImage = new window.Image();
        preloadImage.src = img(url, 1200);
      });
    };
    const idleWindow = window as typeof window & {
      requestIdleCallback?: (callback: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (idleWindow.requestIdleCallback) {
      const idleId = idleWindow.requestIdleCallback(preload);
      return () => idleWindow.cancelIdleCallback?.(idleId);
    }

    const timeoutId = window.setTimeout(preload, 250);
    return () => window.clearTimeout(timeoutId);
  }, [imageUrlsKey, initialImageLoaded]);

  useEffect(() => {
    const container = thumbnailsRef.current;
    const thumbnail = thumbnailRefs.current[currentIndex];
    if (!container || !thumbnail) return;

    container.scrollTo({
      left:
        thumbnail.offsetLeft -
        (container.clientWidth - thumbnail.clientWidth) / 2,
      behavior: "smooth",
    });
  }, [currentIndex]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  const handleSelect = (index: number) => {
    setCurrentIndex(index);
  };

  const openLightbox = () => {
    if (!currentUrl) return;
    setLightboxOpen(true);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
    // Return focus to the photo that opened the viewer.
    window.requestAnimationFrame(() => mainImageRef.current?.focus());
  };


  const hasMany = images.length > 1;

  return (
    <div className={styles.gallery}>
      <div className={styles.stage}>
        {/* LCP image: never lazy. Click / Enter opens the full-screen viewer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={mainImageRef}
          src={mainSrc}
          srcSet={mainSrcSet}
          alt={currentImage?.altText || `product-image-${currentIndex}`}
          width={600}
          height={600}
          className={styles.mainImage}
          fetchPriority="high"
          decoding="async"
          role="button"
          tabIndex={0}
          aria-label={en ? "Open photo full screen" : "ფოტოს სრულ ეკრანზე გახსნა"}
          aria-haspopup="dialog"
          onClick={openLightbox}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openLightbox();
            }
          }}
          onLoad={() => {
            if (currentIndex === 0) setInitialImageLoaded(true);
          }}
        />
        <div aria-hidden="true" className={styles.floorShadow} />

        {(badge || discountPercent > 0) && (
          <div className={styles.badges}>
            {badge && <span className={styles.badge}>{badge}</span>}
            {discountPercent > 0 && (
              <span className={styles.discountBadge} title={`-${Math.abs(discountPercent)}%`} aria-label={`-${Math.abs(discountPercent)}%`}>
                %
              </span>
            )}
          </div>
        )}

        {wishlist && (
          <button
            type="button"
            className={`${styles.roundButton} ${styles.wishlistButton}`}
            aria-pressed={wishlist.active}
            aria-label={
              wishlist.active
                ? en ? "Remove from wishlist" : "სურვილების სიიდან ამოღება"
                : en ? "Add to wishlist" : "სურვილების სიაში დამატება"
            }
            onClick={wishlist.onToggle}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
          </button>
        )}

        {hasMany && (
          <>
            <span className={styles.counter} aria-hidden="true">
              {currentIndex + 1} / {images.length}
            </span>
            <div className={styles.arrows}>
              <button type="button" className={styles.roundButton} onClick={handlePrev} aria-label={en ? "Previous photo" : "წინა ფოტო"}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              </button>
              <button type="button" className={styles.roundButton} onClick={handleNext} aria-label={en ? "Next photo" : "შემდეგი ფოტო"}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
              </button>
            </div>
          </>
        )}
      </div>

      {hasMany && (
        <div ref={thumbnailsRef} className={styles.thumbnails}>
          {images.map((image, i) => (
            <button
              key={`${image.url}-${i}`}
              type="button"
              ref={(element) => {
                thumbnailRefs.current[i] = element;
              }}
              onClick={() => handleSelect(i)}
              aria-label={`${en ? "Photo" : "ფოტო"} ${i + 1}${image.altText ? `: ${image.altText}` : ""}`}
              aria-pressed={currentIndex === i}
              className={`${styles.thumbBox} ${currentIndex === i ? styles.active : ""}`}
            >
              <Image
                src={img(image.url, 200)}
                alt=""
                width={60}
                height={60}
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <ProductLightbox
          images={images}
          index={currentIndex}
          onIndexChange={handleSelect}
          onClose={closeLightbox}
        />
      )}
    </div>
  );
}
