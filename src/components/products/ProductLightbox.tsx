"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { img } from "@/lib/media/img";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import type { ProductGalleryImage } from "./ProductGallery";
import styles from "./ProductLightbox.module.scss";

type Props = {
  images: ProductGalleryImage[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
};

const SWIPE_THRESHOLD = 50;

/** Full-screen product photo viewer (F4): arrows/keys, swipe, Esc, thumbnails, counter. */
export default function ProductLightbox({ images, index, onIndexChange, onClose }: Props) {
  const en = useStorefrontLocale() === "en";
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const thumbsRef = useRef<HTMLDivElement | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const count = images.length;
  const current = images[index];

  const go = (delta: number) => {
    if (count < 2) return;
    onIndexChange((index + delta + count) % count);
  };

  useEffect(() => setMounted(true), []);

  // Lock page scroll while open; the gallery restores focus to the main photo on close.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); go(1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const strip = thumbsRef.current;
    const thumb = strip?.children[index] as HTMLElement | undefined;
    if (!strip || !thumb) return;
    strip.scrollTo({ left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2, behavior: "smooth" });
  }, [index]);

  if (!mounted || !current) return null;

  return createPortal(
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Product photos" : "პროდუქტის ფოტოები"}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
      }}
    >
      <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label={en ? "Close" : "დახურვა"}>
        ×
      </button>

      <span className={styles.counter} aria-live="polite">{index + 1} / {count}</span>

      <div className={styles.stage} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
        {count > 1 && (
          <button type="button" className={`${styles.arrow} ${styles.prev}`} onClick={() => go(-1)} aria-label={en ? "Previous photo" : "წინა ფოტო"}>
            ‹
          </button>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.url}
          className={styles.image}
          src={img(current.url, 1600)}
          alt={current.altText || (en ? `Photo ${index + 1}` : `ფოტო ${index + 1}`)}
          decoding="async"
        />
        {count > 1 && (
          <button type="button" className={`${styles.arrow} ${styles.next}`} onClick={() => go(1)} aria-label={en ? "Next photo" : "შემდეგი ფოტო"}>
            ›
          </button>
        )}
      </div>

      {count > 1 && (
        <div ref={thumbsRef} className={styles.thumbs}>
          {images.map((image, i) => (
            <button
              key={`${image.url}-${i}`}
              type="button"
              className={`${styles.thumb} ${i === index ? styles.thumbActive : ""}`}
              onClick={() => onIndexChange(i)}
              aria-label={en ? `Photo ${i + 1}` : `ფოტო ${i + 1}`}
              aria-current={i === index}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(image.url, 200)} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
